import { act, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { SyncStatus } from './SyncPanel'

test('samples the latest path without rendering every file and stops when sync ends', () => {
  vi.useFakeTimers()
  try {
    let latest = { path: '', scanned: 0 }
    const read = vi.fn(() => latest)
    const panel = render(<SyncStatus activity={{ rootId: 'one', folder: 'Shelf', read }} />)
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow')
    for (let i = 1; i <= 48; i++) latest = { path: i + '.cbz', scanned: i }
    expect(screen.getByRole('status')).toHaveTextContent('0 scanned')
    act(() => vi.advanceTimersByTime(100))
    expect(screen.getByRole('status')).toHaveTextContent('48 scanned')
    expect(screen.getByText('48.cbz')).toBeVisible()
    panel.unmount()
    read.mockClear()
    act(() => vi.advanceTimersByTime(500))
    expect(read).not.toHaveBeenCalled()
  } finally {
    vi.useRealTimers()
  }
})
