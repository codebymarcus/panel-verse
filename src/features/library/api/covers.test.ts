import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { openArchive } from '@/lib/archive/archive'
import { getCover } from './covers'

vi.mock('@/lib/archive/archive', () => ({ openArchive: vi.fn() }))
vi.mock('@/lib/images/thumbnail', () => ({ reduceThumbnail: async () => new Blob(['small']) }))

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.clearAllMocks()
})
afterEach(() => vi.unstubAllGlobals())

const book = { bookId: 'a', name: 'a.cbz', size: 4, lastModified: 1, createdAt: 0 }
const file = new File(['data'], 'a.cbz', { lastModified: 1 })
const signal = new AbortController().signal

test('overlapping views share page zero', async () => {
  const page = vi.fn(async () => new Blob())
  const close = vi.fn()
  vi.mocked(openArchive).mockResolvedValue({ page, count: 10, close })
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
  vi.mocked(openArchive).mockResolvedValue({ page, count: 10, close: vi.fn() })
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
  vi.mocked(openArchive).mockResolvedValue({ page, count: 100, close })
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
  vi.mocked(openArchive).mockResolvedValue({ page: async () => { throw Error('broken') }, count: 1, close })
  expect(await getCover(book, signal, file)).toBeNull()
  expect(close).toHaveBeenCalledOnce()
})
