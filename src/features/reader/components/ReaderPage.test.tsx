import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { ReaderPage } from './ReaderPage'

afterEach(() => { vi.unstubAllGlobals() })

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
