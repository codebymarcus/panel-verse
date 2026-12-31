import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openDb, resolveBook } from '@/lib/storage/db'
import { loadPosition, savePosition } from '@/lib/storage/progress'
import { writeBook } from '@/lib/storage/catalog'
import { importedBooks } from './import'
import { scan } from './scan'
import { listRoots } from './rescan'
import { reconnect, reconnectFolder } from './reconnect'

function directory(name: string, denied = false, partial = false) {
  const handle = Object.defineProperties({ name: 'Issue.cbz', kind: 'file', parent: name }, {
    getFile: { value: async () => new File(['comic'], 'Issue.cbz', { lastModified: 1 }) },
    isSameEntry: { value: async (other: { parent: string }) => other.parent === name },
  })
  return Object.defineProperties({ name }, {
    queryPermission: { value: async () => denied ? 'denied' : 'granted' },
    values: { value: async function* () {
      yield handle
      if (partial) throw Error('Folder disconnected during traversal')
    } },
    isSameEntry: { value: async (other: { name: string }) => name === other.name },
  }) as unknown as FileSystemDirectoryHandle
}

const signal = new AbortController().signal
let id: string
beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  for await (const event of scan(directory('Old'), signal)) expect(event.type).toBe('added')
  const [book] = await importedBooks()
  id = book.bookId
  const db = await openDb()
  await writeBook(db, { ...book, favorite: true, manualSeries: 'Keep me' })
  db.close()
  await savePosition({ bookId: id, index: 4, offset: .3 })
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

test('denial, cancelled selection and declined relink preserve history and manual edits', async () => {
  const before = await importedBooks()
  const [root] = await listRoots()
  vi.stubGlobal('showDirectoryPicker', vi.fn().mockResolvedValueOnce(directory('New', true))
    .mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError')).mockResolvedValueOnce(directory('New')))
  vi.spyOn(window, 'confirm').mockReturnValue(false)
  expect((await reconnectFolder(root, signal)).failed).toBe(1)
  expect((await reconnectFolder(root, signal)).cancelled).toBe(true)
  expect((await reconnectFolder(root, signal)).cancelled).toBe(true)
  expect(await listRoots()).toEqual([root])
  expect(await importedBooks()).toEqual(before)
  expect(await loadPosition(id)).toMatchObject({ index: 4, offset: .3 })
})

test('an incomplete scan cannot commit a partially replaced folder', async () => {
  const [root] = await listRoots()
  const before = await importedBooks()
  vi.stubGlobal('showDirectoryPicker', async () => directory('Partial', false, true))
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  expect(await reconnectFolder(root, signal)).toMatchObject({ updated: 0, failed: 1 })
  expect(await importedBooks()).toEqual(before)
  expect(await listRoots()).toEqual([root])
})

test('a confirmed folder move preserves the root ID and refreshes each saved handle', async () => {
  const [root] = await listRoots()
  vi.stubGlobal('showDirectoryPicker', async () => directory('New'))
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  expect(await reconnectFolder(root, signal)).toMatchObject({ updated: 1, failed: 0 })
  expect(await listRoots()).toMatchObject([{ rootId: root.rootId, name: 'New' }])
  expect(await importedBooks()).toMatchObject([{ bookId: id, handle: { parent: 'New' }, favorite: true, manualSeries: 'Keep me' }])
  expect(await loadPosition(id)).toMatchObject({ index: 4 })
})

test('individual Locate waits for confirmation and keeps the ID on a move', async () => {
  const { value: handle } = await directory('New').values().next()
  vi.stubGlobal('showOpenFilePicker', async () => [handle])
  vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  expect(await reconnect(id)).toBeNull()
  const source = await reconnect(id)
  expect(await resolveBook(source!)).toBe(id)
  const [saved] = await importedBooks()
  expect(saved.rootId).toBeUndefined()
  expect(saved.manualSeries).toBe('Keep me')
  expect(await loadPosition(id)).toMatchObject({ index: 4 })
})
