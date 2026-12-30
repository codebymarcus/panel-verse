import { StrictMode } from 'react'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openArchive } from '@/lib/archive/archive'
import { useReader } from './use-reader'

vi.mock('@/lib/archive/archive', () => ({ openArchive: vi.fn() }))
const source = (name: string) => ({ file: new File([], name) })
const create = vi.fn()
const revoke = vi.fn()

beforeEach(() => {
  vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: revoke })
  create.mockImplementation(() => 'blob:' + create.mock.calls.length)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

test('a slow first page cannot replace a newer comic', async () => {
  let finish!: (blob: Blob) => void
  const slow = new Promise<Blob>(resolve => { finish = resolve })
  const old = { count: 1, close: vi.fn(), page: vi.fn(() => slow) }
  const current = { count: 1, close: vi.fn(), page: vi.fn(async () => new Blob()) }
  vi.mocked(openArchive).mockResolvedValueOnce(old).mockResolvedValueOnce(current)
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
  vi.mocked(openArchive).mockResolvedValueOnce({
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
  vi.mocked(openArchive).mockImplementation(async () => ({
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
