import { defaultPrefs } from '@/features/reader/types'
import { act, renderHook, waitFor } from '@testing-library/react'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openDb } from '@/lib/storage/db'
import { readBooks, writeBook } from '@/lib/storage/catalog'
import { loadPosition, savePosition } from '@/lib/storage/progress'
import { openPageSource } from '@/lib/pages/source'
import { canRead, reopen, selectedSource } from '@/lib/files/source'
import { useReader } from '@/features/reader/hooks/use-reader'
import { openBook, resumeBook } from './open-book'

vi.mock('@/lib/pages/source', () => ({ openPageSource: vi.fn() }))
vi.mock('@/lib/files/source', async original => ({
  ...await original<typeof import('@/lib/files/source')>(), reopen: vi.fn(), canRead: vi.fn(), selectedSource: vi.fn(),
}))

async function saved() {
  const db = await openDb()
  try { return (await readBooks(db))[0] } finally { db.close() }
}

beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  let id = 0
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:' + ++id, revokeObjectURL: vi.fn() })
  const file = new File(['test'], 'Issue.cbz', { lastModified: 1 })
  const handle = { name: file.name } as FileSystemFileHandle
  const db = await openDb()
  await writeBook(db, { bookId: 'a', name: file.name, handle, size: 4, lastModified: 1, createdAt: 1, importedAt: 2 })
  db.close()
  await savePosition({ bookId: 'a', index: 6, offset: .4 })
  vi.mocked(reopen).mockResolvedValue({ file, handle })
  vi.mocked(openPageSource).mockResolvedValue({ count: 10, page: async () => new Blob(), close: vi.fn() })
})
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

test('linked open restores page 7 before recording the first visible page', async () => {
  const { result } = renderHook(() => useReader({ ...defaultPrefs, mode: 'single', rtl: false, fit: 'screen' }))
  await act(async () => result.current.open(await openBook('a')))
  expect(result.current.index).toBe(6)
  expect((await saved()).openedAt).toBeUndefined()
  act(() => result.current.imageLoaded(6, result.current.pages[0].url!, new Image()))
  await waitFor(async () => expect(await saved()).toMatchObject({ bookId: 'a', pageCount: 10, openedAt: expect.any(Number) }))
  expect(await loadPosition('a')).toMatchObject({ index: 6, offset: .4 })
})

test('launch checks only the last displayed book, including a finished or removed one', async () => {
  const db = await openDb()
  const book = await saved()
  await writeBook(db, { ...book, openedAt: 10 })
  await writeBook(db, { ...book, bookId: 'finished', openedAt: 12, completedAt: 13 })
  db.close()
  expect(await resumeBook('finished')).toBeNull()
  expect(await resumeBook('removed')).toBeNull()
  expect(canRead).not.toHaveBeenCalled()
  vi.mocked(canRead).mockResolvedValueOnce(true)
  vi.mocked(selectedSource).mockResolvedValueOnce({ file: new File(['test'], 'Issue.cbz', { lastModified: 1 }), handle: book.handle })
  const source = await resumeBook('a')
  expect(source?.linkedBookId).toBe('a')
  const { result } = renderHook(() => useReader({ ...defaultPrefs, mode: 'continuous', rtl: true, fit: 'width' }))
  await act(() => result.current.open(source!))
  expect(result.current.scroll?.target).toEqual({ index: 6, offset: .4 })
  expect(result.current.rtl).toBe(true)
  expect(reopen).not.toHaveBeenCalled()
})

test('a dropped book needs Locate and keeps its position', async () => {
  const db = await openDb()
  await writeBook(db, { ...await saved(), handle: undefined, openedAt: 5 })
  db.close()
  await expect(resumeBook('a')).rejects.toThrow(/Locate/)
  expect(await loadPosition('a')).toMatchObject({ index: 6, offset: .4 })
})

test('automatic reload never requests file permission', async () => {
  vi.mocked(canRead).mockResolvedValueOnce(false)
  await expect(openBook('a', { automatic: true })).rejects.toThrow(/access/i)
  expect(canRead).toHaveBeenCalled()
  expect(reopen).not.toHaveBeenCalled()
})

test('denied, unavailable and invalid opens leave history unchanged', async () => {
  vi.mocked(reopen).mockRejectedValueOnce(new Error('Denied'))
  await expect(openBook('a')).rejects.toThrow('Denied')
  await expect(openBook('gone')).rejects.toThrow(/library/i)
  vi.mocked(reopen).mockResolvedValueOnce({ file: new File(['test'], 'Issue.cbz', { lastModified: 2 }) })
  await expect(openBook('a')).rejects.toThrow(/changed/i)
  vi.mocked(openPageSource).mockRejectedValueOnce(new Error('Invalid archive'))
  const { result } = renderHook(() => useReader())
  await act(async () => result.current.open(await openBook('a')))
  expect(result.current.error).toBe('Invalid archive')
  expect((await saved()).openedAt).toBeUndefined()
  expect(await loadPosition('a')).toMatchObject({ index: 6 })
})

test('a late image from a closed session cannot mark a comic read', async () => {
  const { result } = renderHook(() => useReader())
  await act(async () => result.current.open(await openBook('a')))
  const url = result.current.pages[0].url!
  act(() => result.current.close())
  act(() => result.current.imageLoaded(6, url, new Image()))
  expect((await saved()).openedAt).toBeUndefined()
})
