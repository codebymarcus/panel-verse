import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { ReaderPage } from './ReaderPage'

const close = vi.fn()
vi.mock('@/lib/archive/archive', () => ({
  openArchive: async (file: File) => {
    if (file.name === 'locked.cbz') throw new Error('Encrypted CBZ. Choose an unencrypted copy.')
    return { count: 10, close, page: vi.fn() }
  },
}))

test('reports the indexed page count and closes the archive on unmount', async () => {
  const { unmount } = render(<ReaderPage />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Book.cbz')] } })
  expect(await screen.findByText('10 pages')).toBeVisible()
  unmount()
  expect(close).toHaveBeenCalledOnce()
})

afterEach(() => { vi.unstubAllGlobals() })

test('explains archive errors and clears them after a successful retry', async () => {
  render(<ReaderPage />)
  const drop = (name: string) => fireEvent.drop(screen.getByRole('main'), {
    dataTransfer: { files: [new File([], name)] },
  })
  drop('locked.cbz')
  expect(await screen.findByRole('alert')).toHaveTextContent(/unencrypted copy/i)
  drop('valid.cbz')
  expect(await screen.findByText('10 pages')).toBeVisible()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('prevents drop navigation and preserves the selection across cancellation and bad drops', async () => {
  const picker = vi.fn().mockRejectedValue(new DOMException('', 'AbortError'))
  vi.stubGlobal('showOpenFilePicker', picker)
  render(<ReaderPage />)
  const main = screen.getByRole('main')
  expect(fireEvent.dragOver(main)).toBe(false)
  expect(fireEvent.drop(main, { dataTransfer: { files: [new File([], 'Original.cbz')] } })).toBe(false)
  expect(screen.getByText('Original.cbz')).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: 'Open CBZ' }))
  expect(picker).toHaveBeenCalledOnce()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText('Original.cbz')).toBeVisible()
  fireEvent.drop(main, { dataTransfer: { files: [new File([], 'wrong.pdf')] } })
  expect(screen.getByRole('alert')).toHaveTextContent(/one CBZ/i)
  expect(screen.getByText('Original.cbz')).toBeVisible()
  picker.mockResolvedValueOnce([{ getFile: async () => new File([], 'Next.CBZ') }])
  await userEvent.click(screen.getByRole('button', { name: 'Open CBZ' }))
  expect(await screen.findByText('Next.CBZ')).toBeVisible()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('keeps the opening action inside the main reading area', () => {
  render(<ReaderPage />)
  expect(screen.getByRole('main')).toContainElement(screen.getByRole('button', { name: 'Open CBZ' }))
})
