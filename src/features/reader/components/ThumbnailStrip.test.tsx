import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ThumbnailStrip } from './ThumbnailStrip'

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(840)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  let id = 0
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:' + ++id, revokeObjectURL: vi.fn() })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('thumbnail 8 selects index 7 and marks it as the current page', async () => {
  const show = vi.fn()
  const props = { count: 10, rtl: false, show, thumbnail: async () => new Blob() }
  const { rerender } = render(<ThumbnailStrip {...props} index={0} />)
  await userEvent.click(screen.getByRole('button', { name: 'Go to page 8' }))
  expect(show).toHaveBeenCalledWith(7)
  rerender(<ThumbnailStrip {...props} index={7} />)
  expect(screen.getByRole('button', { name: 'Go to page 8' })).toHaveAttribute('aria-current', 'page')
})

test('only requests visible previews and releases URLs on scroll and close', async () => {
  const thumbnail = vi.fn(async (index: number, signal: AbortSignal) => signal.aborted ? null : new Blob([String(index)]))
  const { unmount } = render(<ThumbnailStrip count={1000} index={0} rtl={false} show={vi.fn()} thumbnail={thumbnail} />)
  await waitFor(() => expect(document.images).toHaveLength(10))
  const strip = screen.getByRole('region', { name: 'Page thumbnails' })
  expect(thumbnail).toHaveBeenCalledTimes(10)
  fireEvent.scroll(strip, { target: { scrollLeft: 8400 } })
  await screen.findByRole('button', { name: 'Go to page 101' })
  expect(thumbnail.mock.calls[0][1].aborted).toBe(true)
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(10)
  await waitFor(() => expect(document.images).toHaveLength(10))
  unmount()
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(20)
})
