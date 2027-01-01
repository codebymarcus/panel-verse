import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { readTotals } from '@/lib/storage/statistics'
import { ReadingStats } from './ReadingStats'

vi.mock('@/lib/storage/statistics', () => ({ readTotals: vi.fn() }))

beforeEach(() => {
  vi.mocked(readTotals).mockReset()
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
})

test('loads totals on demand and refreshes when reopened', async () => {
  const user = userEvent.setup()
  vi.mocked(readTotals).mockResolvedValueOnce({ activeMs: 3723000, pages: 3, books: 1 })
    .mockResolvedValueOnce({ activeMs: 5000, pages: 1, books: 0 })
  render(<ReadingStats />)
  expect(readTotals).not.toHaveBeenCalled()
  const trigger = screen.getByRole('button', { name: 'Statistics' })
  await user.click(trigger)
  expect(screen.getByRole('dialog', { name: 'Reading statistics' })).toBeVisible()
  expect(await screen.findByText('1h 2m 3s')).toBeVisible()
  expect(screen.getByText('3 pages')).toBeVisible()
  expect(screen.getByText('1 book')).toBeVisible()
  expect(screen.getByText(/earlier reading history/i)).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  await user.click(trigger)
  expect(await screen.findByText('1 page')).toBeVisible()
  expect(screen.getByText('0 books')).toBeVisible()
})

test('distinguishes loading from an empty library', async () => {
  let resolve!: (data: Awaited<ReturnType<typeof readTotals>>) => void
  const pending = new Promise<Awaited<ReturnType<typeof readTotals>>>(done => { resolve = done })
  vi.mocked(readTotals).mockReturnValueOnce(pending)
  render(<ReadingStats />)
  await userEvent.click(screen.getByText('Statistics'))
  expect(screen.getByRole('status')).toHaveTextContent(/loading/i)
  resolve({ activeMs: 0, pages: 0, books: 0 })
  expect(await screen.findByText('0 pages')).toBeVisible()
  expect(screen.getByText(/open a comic/i)).toBeVisible()
})

test('retries a failed read without showing misleading zeros', async () => {
  vi.mocked(readTotals).mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ activeMs: 59000, pages: 2, books: 2 })
  render(<ReadingStats />)
  await userEvent.click(screen.getByText('Statistics'))
  expect(await screen.findByRole('alert')).toBeVisible()
  expect(screen.queryByText('0 pages')).toBeNull()
  await userEvent.click(screen.getByText('Try again'))
  expect(await screen.findByText('59s')).toBeVisible()
  expect(screen.getByText('2 books')).toBeVisible()
})
