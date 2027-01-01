import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { createPageCache } from '../utils/cache'
import { ContinuousPages } from './ContinuousPages'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('restoring a fractional page survives pixel rounding until the reader scrolls', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(401)
  const cache = createPageCache({ count: 10, page: () => new Promise<Blob>(() => {}) })
  const onIndex = vi.fn()
  const { unmount } = render(<ContinuousPages count={10} cache={cache} onIndex={onIndex}
    target={{ index: 6, offset: .4 }} />)
  const root = screen.getByRole('region')
  root.scrollTop = Math.round(root.scrollTop)
  fireEvent.scroll(root)
  expect(onIndex).toHaveBeenLastCalledWith(6, .4)
  root.scrollTop += 12
  fireEvent.scroll(root)
  expect(onIndex.mock.lastCall?.[1]).toBeGreaterThan(.4)
  unmount()
  cache.close()
})

test('only a fresh downward gesture at the bottom requests completion', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400)
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:page', revokeObjectURL: vi.fn() })
  const cache = createPageCache({ count: 1, page: async () => new Blob() })
  const forward = vi.fn()
  const { unmount } = render(<ContinuousPages count={1} cache={cache} onIndex={vi.fn()}
    target={{ index: 0 }} onForward={forward} />)
  const root = screen.getByRole('region')
  Object.defineProperty(root, 'scrollHeight', { value: 900 })
  fireEvent.load(await screen.findByAltText('Page 1 of 1'))
  let now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  fireEvent.wheel(root, { deltaY: 100 })
  root.scrollTop = 500
  fireEvent.scroll(root)
  for (let i = 0; i < 10; i++) {
    now += 80
    fireEvent.wheel(root, { deltaY: 10 - i })
  }
  now += 500
  fireEvent.wheel(root, { ctrlKey: true, deltaY: 50 })
  expect(forward).not.toHaveBeenCalled()
  now += 500
  fireEvent.wheel(root, { deltaY: 50 })
  expect(forward).toHaveBeenCalledOnce()
  unmount()
  cache.close()
})

test('the first and last pages clear both overlays even when the thumbnail strip expands', async () => {
  let resize!: () => void
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resize = callback }
    observe() {}
    disconnect() {}
  })
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400)
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:page', revokeObjectURL: vi.fn() })
  const cache = createPageCache({ count: 1, page: async () => new Blob() })
  const { container, unmount } = render(<div data-idle="false">
    <div data-controls="top" />
    <ContinuousPages count={1} cache={cache} onIndex={vi.fn()} target={{ index: 0 }} />
    <div data-controls="bottom" />
  </div>)
  const slot = (await screen.findByAltText('Page 1 of 1')).parentElement!
  const track = slot.parentElement!
  const viewport = track.parentElement!
  const [top, bottom] = container.querySelectorAll('[data-controls]')
  Object.defineProperty(top, 'offsetHeight', { value: 60 })
  let height = 65
  Object.defineProperty(bottom, 'offsetHeight', { get: () => height })
  act(resize)
  const start = parseFloat(slot.style.top)
  const end = start + parseFloat(slot.style.height)
  expect(start).toBeGreaterThan(60)
  expect(parseFloat(track.style.height) - end).toBeGreaterThan(height)
  const position = viewport.scrollTop
  height = 180
  act(resize)
  expect(parseFloat(track.style.height) - end).toBeGreaterThan(height)
  expect(viewport.scrollTop).toBe(position)
  unmount()
  cache.close()
})

test('holds the center through measurement and resize, then jumps without decoding intervening pages', async () => {
  let width = 600
  let resize!: () => void
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400)
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resize = callback }
    observe() {}
    disconnect() {}
  })
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  const live = new Set<string>()
  let id = 0
  vi.stubGlobal('URL', {
    createObjectURL: () => {
      const url = 'blob:' + ++id
      live.add(url)
      return url
    },
    revokeObjectURL: (url: string) => live.delete(url),
  })
  const page = vi.fn(async (index: number) => new Blob([String(index)]))
  const cache = createPageCache({ count: 100, page })
  const onIndex = vi.fn()
  const onDisplay = vi.fn()
  const props = { count: 100, cache, onIndex, onDisplay }
  const { rerender, unmount } = render(<ContinuousPages {...props} target={{ index: 12 }} />)
  const root = screen.getByRole('region', { name: 'Continuous pages' })
  const img = await screen.findByAltText('Page 13 of 100')
  const neighbor = await screen.findByAltText('Page 12 of 100')
  Object.defineProperties(neighbor, { naturalWidth: { value: 600 }, naturalHeight: { value: 1200 } })
  fireEvent.load(neighbor)
  expect(onDisplay).not.toHaveBeenCalled()
  await screen.findByAltText('Page 14 of 100')
  root.scrollTop += 100
  fireEvent.scroll(root)
  const fraction = () => {
    const slot = img.parentElement!
    return (root.scrollTop + 200 - parseFloat(slot.style.top)) / parseFloat(slot.style.height)
  }
  const before = fraction()
  Object.defineProperties(img, { naturalWidth: { value: 600 }, naturalHeight: { value: 1200 } })
  fireEvent.load(img)
  expect(onDisplay).toHaveBeenCalledWith(12)
  expect(fraction()).toBeCloseTo(before, 2)
  width = 480
  act(() => resize())
  expect(fraction()).toBeCloseTo(before, 2)
  expect(onIndex).toHaveBeenLastCalledWith(12, expect.closeTo(before, 2))
  rerender(<ContinuousPages {...props} target={{ index: 12, offset: .65 }} />)
  expect(fraction()).toBeCloseTo(.65, 2)
  rerender(<ContinuousPages {...props} target={{ index: 80 }} />)
  await screen.findByAltText('Page 81 of 100')
  expect(page.mock.calls.every(([i]) => Math.abs(i - 12) <= 1 || Math.abs(i - 80) <= 1)).toBe(true)
  expect(screen.getAllByRole('img').length).toBeLessThanOrEqual(3)
  expect(live.size).toBeLessThanOrEqual(3)
  root.scrollTop += 720
  fireEvent.scroll(root)
  await waitFor(() => expect(onIndex).toHaveBeenLastCalledWith(81, expect.any(Number)))
  unmount()
  expect(live.size).toBe(0)
})
