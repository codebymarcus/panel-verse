import { defaultPrefs } from '../types'
import { StrictMode } from 'react'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openPageSource } from '@/lib/pages/source'
import { useReader } from './use-reader'
import { IDBFactory } from 'fake-indexeddb'
import * as statistics from '@/lib/storage/statistics'
import * as progress from '@/lib/storage/progress'
import { openDb } from '@/lib/storage/db'
import { readBooks } from '@/lib/storage/catalog'

vi.mock('@/lib/pages/source', () => ({ openPageSource: vi.fn() }))
const source = (name: string) => ({ file: new File([], name) })
const create = vi.fn()
const revoke = vi.fn()

beforeEach(() => {
  vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: revoke })
  create.mockImplementation(() => 'blob:' + create.mock.calls.length)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

test.each([1, 3])('only explicit forward completes a %i-page RTL book once', async count => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  const finish = vi.spyOn(progress, 'finishBook')
  vi.mocked(openPageSource).mockResolvedValueOnce({ count, close: vi.fn(), page: async () => new Blob() })
  const { result } = renderHook(() => useReader({ ...defaultPrefs, mode: 'spread', rtl: true, fit: 'screen' }))
  await act(() => result.current.open(source('End.cbz')))
  await act(() => result.current.show(count - 1))
  act(() => {
    for (const page of result.current.pages) result.current.imageLoaded(page.index, page.url!, new Image())
  })
  expect(finish).not.toHaveBeenCalled()
  await act(async () => {
    result.current.turn(1)
    result.current.turn(1)
    await finish.mock.results[0].value
  })
  expect(finish).toHaveBeenCalledOnce()
  finish.mockRestore()
  const db = await openDb()
  const [book] = await readBooks(db)
  expect(book.completedAt).toBeTypeOf('number')
  expect(await progress.loadPosition(book.bookId)).toMatchObject({ index: count - 1 })
  await act(() => result.current.readAgain())
  expect(result.current.index).toBe(0)
  expect((await readBooks(db))[0].completedAt).toBeUndefined()
  expect(await progress.loadPosition(book.bookId)).toMatchObject({ index: 0 })
  db.close()
})

test('a slow first page cannot replace a newer comic', async () => {
  let finish!: (blob: Blob) => void
  const slow = new Promise<Blob>(resolve => { finish = resolve })
  const old = { count: 1, close: vi.fn(), page: vi.fn(() => slow) }
  const current = { count: 1, close: vi.fn(), page: vi.fn(async () => new Blob()) }
  vi.mocked(openPageSource).mockResolvedValueOnce(old).mockResolvedValueOnce(current)
  const { result, unmount } = renderHook(useReader, { wrapper: StrictMode })
  await act(async () => { void result.current.open(source('old.cbz')) })
  expect(old.page).toHaveBeenCalledWith(0)
  await act(() => result.current.open(source('new.cbz')))
  await act(async () => { finish(new Blob()) })
  expect(old.close).toHaveBeenCalledOnce()
  expect(result.current.source?.file.name).toBe('new.cbz')
  expect(result.current.pages[0].url).toBe('blob:1')
  expect(create).toHaveBeenCalledOnce()
  unmount()
  expect(current.close).toHaveBeenCalledOnce()
  expect(revoke).toHaveBeenCalledWith('blob:1')
})

test('clamps oversized jumps and leaves the first and last pages visible at the boundaries', async () => {
  vi.mocked(openPageSource).mockResolvedValueOnce({
    count: 5, close: vi.fn(), page: async () => new Blob(),
  })
  const { result } = renderHook(useReader)
  await act(() => result.current.open(source('book.cbz')))
  await act(() => result.current.show(100))
  expect(result.current.index).toBe(4)
  const last = result.current.pages[0].url
  act(() => result.current.turn(1))
  expect(result.current.pages[0].url).toBe(last)
  await act(() => result.current.show(-10))
  expect(result.current.index).toBe(0)
  expect(result.current.pages[0].url).toBeTruthy()
})

test('releases each URL on replacement and explicit close', async () => {
  vi.mocked(openPageSource).mockImplementation(async () => ({
    count: 2, close: vi.fn(), page: async () => new Blob(),
  }))
  const { result, unmount } = renderHook(useReader, { wrapper: StrictMode })
  await act(() => result.current.open(source('one.cbz')))
  await act(() => result.current.show(1))
  await act(() => result.current.open(source('two.cbz')))
  act(() => result.current.close())
  expect(result.current.source).toBeNull()
  unmount()
  expect(revoke.mock.calls).toEqual([['blob:1'], ['blob:2'], ['blob:3']])
})

test('time starts on image display and excludes pending and failed pages', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  const save = vi.spyOn(statistics, 'addReadingTime').mockResolvedValue()
  vi.mocked(openPageSource).mockResolvedValueOnce({
    count: 3, close: vi.fn(), page: async () => new Blob(),
  })
  const { result } = renderHook(() => useReader({ ...defaultPrefs, mode: 'single' }))
  await act(() => result.current.open(source('Timing.cbz')))
  const now = vi.spyOn(performance, 'now').mockReturnValue(10000)
  act(() => result.current.imageLoaded(0, result.current.pages[0].url!, new Image()))
  now.mockReturnValue(13000)
  await act(() => result.current.show(1))
  expect(save).toHaveBeenCalledWith(result.current.bookId, 3000, expect.anything())
  now.mockReturnValue(16000)
  act(() => result.current.decodeFailed(result.current.pages[0].url!))
  now.mockReturnValue(19000)
  act(() => result.current.close())
  expect(save).toHaveBeenCalledOnce()
})

test('counts only displayed spread pages, excluding abandoned and failed images', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  const record = vi.spyOn(statistics, 'recordPages').mockResolvedValue()
  vi.mocked(openPageSource).mockResolvedValueOnce({
    count: 6, close: vi.fn(), page: async () => new Blob(),
  })
  const { result } = renderHook(() => useReader())
  await act(() => result.current.open(source('Spread.cbz')))
  const stale = result.current.pages[0].url!
  await act(() => result.current.show(1))
  const [left, right] = result.current.pages
  act(() => result.current.imageLoaded(0, stale, new Image()))
  act(() => result.current.imageLoaded(left.index, left.url!, new Image()))
  expect(record).not.toHaveBeenCalled()
  act(() => result.current.imageLoaded(right.index, right.url!, new Image()))
  expect(record).toHaveBeenCalledWith(result.current.bookId, [1, 2], expect.anything())
  await act(() => result.current.show(3))
  const [failed, good] = result.current.pages
  act(() => result.current.decodeFailed(failed.url!))
  act(() => result.current.imageLoaded(good.index, good.url!, new Image()))
  expect(record.mock.calls.map(call => call[1])).toEqual([[1, 2], [4]])
})

test('continuous mode ignores neighbors, duplicate notifications and hidden pages', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  const record = vi.spyOn(statistics, 'recordPages').mockResolvedValue()
  vi.mocked(openPageSource).mockResolvedValueOnce({
    count: 5, close: vi.fn(), page: async () => new Blob(),
  })
  const { result } = renderHook(() => useReader({ ...defaultPrefs, mode: 'continuous' }))
  await act(() => result.current.open(source('Vertical.cbz')))
  act(() => result.current.onScrollDisplay(0))
  expect(record).not.toHaveBeenCalled()
  hidden.mockReturnValue(false)
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  act(() => result.current.onScrollIndex(2, .5))
  act(() => {
    result.current.onScrollDisplay(1)
    result.current.onScrollDisplay(2)
    result.current.onScrollDisplay(2)
  })
  expect(record.mock.calls.map(call => call[1])).toEqual([[2]])
})
