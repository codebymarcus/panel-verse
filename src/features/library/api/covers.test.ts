import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { openPageSource } from '@/lib/pages/source'
import { getCover } from './covers'
import { openDb } from '@/lib/storage/db'
import { writeBook } from '@/lib/storage/catalog'
import { removeBook } from './import'
import { IDBKeyRange } from 'fake-indexeddb'

vi.mock('@/lib/pages/source', () => ({ openPageSource: vi.fn() }))
vi.mock('@/lib/images/thumbnail', () => ({ reduceThumbnail: async () => new Blob(['small']) }))

beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.stubGlobal('IDBKeyRange', IDBKeyRange)
  const db = await openDb()
  await writeBook(db, book)
  db.close()
  vi.clearAllMocks()
})
afterEach(() => vi.unstubAllGlobals())

const book = { bookId: 'a', name: 'a.cbz', size: 4, lastModified: 1, createdAt: 0 }
const file = new File(['data'], 'a.cbz', { lastModified: 1 })
const signal = new AbortController().signal

test('removing a comic cancels shared cover work', async () => {
  let finish!: (blob: Blob) => void
  const pending = new Promise<Blob>(resolve => { finish = resolve })
  const page = vi.fn(() => pending)
  vi.mocked(openPageSource).mockResolvedValue({ page, count: 1, close: vi.fn() })
  const first = getCover(book, signal, file)
  const second = getCover(book, signal, file)
  await vi.waitFor(() => expect(page).toHaveBeenCalledOnce())
  await removeBook(book.bookId)
  expect(vi.mocked(openPageSource).mock.calls[0][1]?.aborted).toBe(true)
  finish(new Blob())
  expect(await Promise.all([first, second])).toEqual([null, null])
})

test('skips extraction if a card left the viewport while opening its file', async () => {
  let visible = true
  const pending = getCover(book, signal, file, () => visible)
  visible = false
  expect(await pending).toBeNull()
  expect(openPageSource).not.toHaveBeenCalled()
})

test('overlapping views share page zero', async () => {
  const page = vi.fn(async () => new Blob())
  const close = vi.fn()
  vi.mocked(openPageSource).mockResolvedValue({ page, count: 10, close })
  const first = getCover(book, signal, file)
  const second = getCover(book, signal, file)
  expect(await second).toBeTruthy()
  expect(await first).toBeTruthy()
  expect(page.mock.calls).toEqual([[0]])
  expect(close).toHaveBeenCalledOnce()
})

test('scrolling away cancels only the departing view and revisions stay separate', async () => {
  const controller = new AbortController()
  const page = vi.fn(async () => new Blob())
  vi.mocked(openPageSource).mockResolvedValue({ page, count: 10, close: vi.fn() })
  const first = getCover(book, controller.signal, file)
  const second = getCover(book, signal, file)
  controller.abort()
  expect(await first).toBeNull()
  expect(await second).toBeTruthy()
  expect(page).toHaveBeenCalledOnce()
  const updated = new File(['data'], book.name, { lastModified: 2 })
  expect(await getCover(book, signal, updated)).toBeTruthy()
  expect(await getCover({ ...book, lastModified: 2 }, signal)).toBeTruthy()
  expect(page.mock.calls).toEqual([[0], [0]])
})

test('extracts only the cover once per revision and reuses it without file access', async () => {
  const page = vi.fn(async () => new Blob())
  const close = vi.fn()
  vi.mocked(openPageSource).mockResolvedValue({ page, count: 100, close })
  expect(await getCover(book, signal, file)).toBeTruthy()
  expect(await getCover(book, signal)).toBeTruthy()
  expect(page.mock.calls).toEqual([[0]])
  expect(close).toHaveBeenCalledOnce()
  expect(await getCover({ ...book, size: 7 }, signal)).toBeNull()
})

test('browsing never prompts and a broken cover releases the archive', async () => {
  const requestPermission = vi.fn()
  const handle = { queryPermission: async () => 'prompt', requestPermission, getFile: vi.fn() }
  expect(await getCover({ ...book, handle: handle as unknown as FileSystemFileHandle }, signal)).toBeNull()
  expect(requestPermission).not.toHaveBeenCalled()
  expect(handle.getFile).not.toHaveBeenCalled()
  const close = vi.fn()
  vi.mocked(openPageSource).mockResolvedValue({ page: async () => { throw Error('broken') }, count: 1, close })
  expect(await getCover(book, signal, file)).toBeNull()
  expect(close).toHaveBeenCalledOnce()
})

test.each(['Story.CBR', 'Story.PDF'])('reduces the first page of %s and caches it for offline access', async name => {
  const item = { ...book, name }
  const db = await openDb()
  await writeBook(db, item)
  db.close()
  const page = vi.fn(async () => new Blob())
  const close = vi.fn()
  vi.mocked(openPageSource).mockResolvedValue({ page, count: 2, close })
  expect(await getCover(item, signal, new File(['data'], item.name, { lastModified: 1 }))).toBeTruthy()
  expect(await getCover(item, signal)).toBeTruthy()
  expect(page.mock.calls).toEqual([[0]])
  expect(close).toHaveBeenCalledOnce()
})
