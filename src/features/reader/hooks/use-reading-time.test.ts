import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { addReadingTime } from '@/lib/storage/statistics'
import { useReadingTime } from './use-reading-time'

vi.mock('@/lib/storage/statistics', () => ({ addReadingTime: vi.fn(async () => {}) }))

function total(book = 'a') {
  return vi.mocked(addReadingTime).mock.calls.reduce((ms, [id, delta]) => id === book ? ms + delta : ms, 0)
}

let hidden = false
let focused = true
beforeEach(() => {
  vi.useFakeTimers()
  hidden = false
  focused = true
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  vi.spyOn(document, 'hasFocus').mockImplementation(() => focused)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

test('starts on display, flushes every 15 seconds and caps inactivity at 60 seconds', () => {
  const { result } = renderHook(useReadingTime)
  vi.advanceTimersByTime(30000)
  expect(total()).toBe(0)
  result.current('a')
  vi.advanceTimersByTime(15000)
  expect(total()).toBe(15000)
  vi.advanceTimersByTime(75000)
  expect(total()).toBe(60000)
  window.dispatchEvent(new Event('keydown'))
  vi.advanceTimersByTime(1200)
  result.current()
  expect(total()).toBe(61200)
})

test('flushes on hiding and blur and only resumes while visible and focused', () => {
  const { result } = renderHook(useReadingTime)
  result.current('a')
  vi.advanceTimersByTime(1234)
  hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
  expect(total()).toBe(1234)
  window.dispatchEvent(new Event('pointerdown'))
  vi.advanceTimersByTime(90000)
  expect(total()).toBe(1234)
  hidden = false
  document.dispatchEvent(new Event('visibilitychange'))
  vi.advanceTimersByTime(1000)
  focused = false
  window.dispatchEvent(new Event('blur'))
  vi.advanceTimersByTime(50000)
  expect(total()).toBe(2234)
  focused = true
  window.dispatchEvent(new Event('focus'))
  vi.advanceTimersByTime(400)
  window.dispatchEvent(new Event('pagehide'))
  vi.advanceTimersByTime(30000)
  expect(total()).toBe(2634)
})

test('display repeats, handoff, completion and remount count each interval once', () => {
  const first = renderHook(useReadingTime)
  first.result.current('a')
  vi.advanceTimersByTime(2000)
  first.result.current('a')
  vi.advanceTimersByTime(1000)
  first.result.current('b')
  vi.advanceTimersByTime(4000)
  first.result.current()
  vi.advanceTimersByTime(5000)
  first.unmount()
  const second = renderHook(useReadingTime)
  second.result.current('b')
  vi.advanceTimersByTime(2000)
  second.unmount()
  expect(total()).toBe(3000)
  expect(total('b')).toBe(6000)
})

test('only the tab holding the reading lock counts time', async () => {
  let queue = Promise.resolve()
  vi.stubGlobal('navigator', { locks: {
    request: (_name: string, options: LockOptions, run: () => Promise<void>) => {
      queue = queue.then(() => options.signal?.aborted ? undefined : run())
      return queue
    },
  } })
  const first = renderHook(useReadingTime)
  const second = renderHook(useReadingTime)
  first.result.current('a')
  second.result.current('b')
  await vi.advanceTimersByTimeAsync(18000)
  first.unmount()
  await vi.advanceTimersByTimeAsync(2000)
  second.unmount()
  expect(total()).toBe(18000)
  expect(total('b')).toBe(2000)
})
