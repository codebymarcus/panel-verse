import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openPageSource } from '@/lib/pages/source'
import { useReader } from '@/features/reader/hooks/use-reader'
import { defaultPrefs } from '@/features/reader'
import { nextInSeries } from '@/features/library'
import { openBook } from './open-book'
import { advancePastEnd } from './chapters'
import { finishBook } from '@/lib/storage/progress'

vi.mock('@/features/library', () => ({ nextInSeries: vi.fn() }))
vi.mock('./open-book', () => ({ openBook: vi.fn() }))
vi.mock('@/lib/pages/source', () => ({ openPageSource: vi.fn() }))
vi.mock('@/lib/storage/db', () => ({
  openDb: async () => ({ close() {} }),
  resolveBook: async ({ file }: { file: File }) => file.name,
}))
vi.mock('@/lib/storage/catalog', () => ({ recordDisplay: async () => {} }))
vi.mock('@/lib/storage/progress', () => ({
  savePosition: async () => {}, loadPosition: async () => null, finishBook: vi.fn(async () => 'First'),
}))

beforeEach(() => {
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:page', revokeObjectURL: vi.fn() })
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ close() {} })))
  vi.mocked(openPageSource).mockImplementation(async () => ({ count: 1, close() {}, page: async () => new Blob() }))
  vi.mocked(nextInSeries).mockResolvedValue('next')
  vi.mocked(openBook).mockResolvedValue({ linkedBookId: 'next', file: new File([], 'next') })
})
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals() })

async function finish(enabled = true) {
  const { result } = renderHook(() => useReader({ ...defaultPrefs, autoAdvance: enabled }, undefined, undefined, advancePastEnd))
  await act(() => result.current.open({ file: new File([], 'first') }))
  act(() => result.current.imageLoaded(0, 'blob:page', new Image()))
  await act(async () => {
    for (let i = 0; i < 3; i++) result.current.turn(1)
  })
  expect(finishBook).toHaveBeenCalledOnce()
  return result
}

test('three rapid forward actions hand off once without a permission prompt', async () => {
  const result = await finish()
  await waitFor(() => expect(result.current.bookId).toBe('next'))
  expect(openBook).toHaveBeenCalledExactlyOnceWith('next', { automatic: true })
  expect(vi.mocked(openPageSource).mock.calls.map(([file]) => file.name)).toEqual(['first', 'next'])
  expect(vi.mocked(openPageSource).mock.calls[1][1]?.aborted).toBe(false)
  expect(result.current.end).toBeUndefined()
})

test.each(['disabled', 'no unique next', 'access denied', 'bad image'])('retains completion for %s', async reason => {
  if (reason === 'no unique next') vi.mocked(nextInSeries).mockResolvedValueOnce(null)
  if (reason === 'access denied') vi.mocked(openBook).mockRejectedValueOnce(Error('Access denied'))
  if (reason === 'bad image') vi.mocked(createImageBitmap).mockRejectedValueOnce(Error('Invalid image'))
  const result = await finish(reason !== 'disabled')
  expect(result.current.bookId).toBe('first')
  expect(result.current.end?.title).toBe('First')
  if (reason === 'disabled' || reason === 'no unique next') expect(openBook).not.toHaveBeenCalled()
  else expect(result.current.end?.error).toBeTruthy()
})

test('a late handoff cannot replace a newly selected comic', async () => {
  let release!: () => void
  vi.mocked(openBook).mockImplementationOnce(() => new Promise(resolve => {
    release = () => resolve({ file: new File([], 'next') })
  }))
  const result = await finish()
  await act(() => result.current.open({ file: new File([], 'other') }))
  await act(async () => release())
  expect(result.current.bookId).toBe('other')
  expect(openPageSource).toHaveBeenCalledTimes(2)
})
