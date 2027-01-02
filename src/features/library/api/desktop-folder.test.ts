import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { listBookmarks, toggleBookmark } from '@/lib/storage/bookmarks'
import { savePosition, loadPosition } from '@/lib/storage/progress'
import { importedBooks, removeBook } from './import'
import { listRoots, rescan } from './rescan'
import { scan } from './scan'

const folder = { desktopFolder: 'folder:one', name: 'Shelf' }
const item = (name: string) => ({
  name, desktopId: name, relative: 'Volume/' + name, size: 42, lastModified: 100,
})
const first = item('a.cbz')
const second = item('b.cbr')
const bridge = {
  start: vi.fn(async () => 'scan'),
  next: vi.fn(async () => ({ done: true, entries: [first, second] })),
  stop: vi.fn(), read: vi.fn(), retain: vi.fn(),
}
beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.stubGlobal('IDBKeyRange', IDBKeyRange)
  vi.stubGlobal('desktopComics', bridge)
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.clearAllMocks() })

async function loadShelf() {
  for await (const entry of scan(folder, new AbortController().signal)) expect(entry.type).toBe('added')
  const [root] = await listRoots()
  return root.rootId
}

test('cancelling between files keeps committed entries and releases unused references', async () => {
  const controller = new AbortController()
  const iterator = scan(folder, controller.signal)
  expect((await iterator.next()).value).toMatchObject({ type: 'added', path: first.relative })
  controller.abort()
  expect((await iterator.next()).done).toBe(true)
  expect(bridge.stop).toHaveBeenCalledWith('scan')
  expect(bridge.retain).toHaveBeenLastCalledWith([first.desktopId, folder.desktopFolder])
  expect(bridge.read).not.toHaveBeenCalled()
  const books = await importedBooks()
  expect(books).toMatchObject([{ desktopId: first.desktopId }])
  await removeBook(books[0].bookId)
  expect(bridge.retain).toHaveBeenLastCalledWith([folder.desktopFolder])
})

test('cancelling a rescan does not commit partial results or mark absent files missing', async () => {
  const id = await loadShelf()
  const before = await importedBooks()
  const controller = new AbortController()
  bridge.next.mockResolvedValueOnce({ done: false, entries: [item('new.pdf')] })
  const result = await rescan(id, controller.signal, { progress: () => controller.abort() })
  expect(result.cancelled).toBe(true)
  expect(await importedBooks()).toEqual(before)
  expect(bridge.next).toHaveBeenCalledTimes(2)
  expect(bridge.stop).toHaveBeenCalledTimes(2)
})

test('renaming a comic needs confirmation and preserves its identity, history and bookmarks', async () => {
  const id = await loadShelf()
  const { bookId } = (await importedBooks()).find(book => book.name === first.name)!
  await toggleBookmark(bookId, 3)
  await savePosition({ bookId, index: 4, offset: .25 })
  const moved = item('moved.cbz')
  bridge.next.mockResolvedValueOnce({ done: true, entries: [moved, second] })
    .mockResolvedValueOnce({ done: true, entries: [moved, second] })
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  const signal = new AbortController().signal
  expect(await rescan(id, signal, { automatic: true })).toMatchObject({ failed: 1, missing: 0 })
  expect(confirm).not.toHaveBeenCalled()
  expect(await rescan(id, signal)).toMatchObject({ updated: 1, unchanged: 1 })
  expect(confirm).toHaveBeenCalledOnce()
  expect((await importedBooks()).find(book => book.bookId === bookId)).toMatchObject({ desktopId: moved.desktopId })
  expect(await loadPosition(bookId)).toMatchObject({ index: 4, offset: .25 })
  expect(await listBookmarks(bookId)).toEqual([3])
  expect(bridge.retain.mock.calls.at(-1)?.[0]).not.toContain(first.desktopId)
})

test('reconnecting a moved folder replaces references only after a complete scan', async () => {
  const rootId = await loadShelf()
  const before = await importedBooks()
  const handle = { desktopFolder: 'folder:two', name: 'New shelf' }
  const reconnect = () => rescan(rootId, new AbortController().signal, { handle, reconnect: true })
  bridge.next.mockRejectedValueOnce(new Error('Disconnected'))
  expect(await reconnect()).toMatchObject({ failed: 1 })
  expect(await importedBooks()).toEqual(before)
  expect((await listRoots())[0].handle).toEqual(folder)
  bridge.next.mockResolvedValueOnce({ done: true, entries: [first, second].map(entry =>
    ({ ...entry, desktopId: 'new-' + entry.desktopId })) })
  expect(await reconnect()).toMatchObject({ updated: 2, added: 0, failed: 0 })
  expect((await listRoots())[0]).toMatchObject({ handle, rootId })
  expect((await importedBooks()).map(book => book.bookId).sort()).toEqual(before.map(book => book.bookId).sort())
  expect(bridge.retain.mock.calls.at(-1)?.[0]).not.toContain(folder.desktopFolder)
})
