import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ReaderPage } from './ReaderPage'

const close = vi.fn()
vi.mock('@/lib/archive/archive', () => ({
  openArchive: async (file: File) => {
    if (file.name === 'locked.cbz') throw new Error('Encrypted CBZ. Choose an unencrypted copy.')
    return { count: 10, close, page: async () => new Blob() }
  },
}))

test('reports the indexed page count and closes the archive on unmount', async () => {
  const { unmount } = render(<ReaderPage />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Book.cbz')] } })
  expect(await screen.findByText('10 pages')).toBeVisible()
  unmount()
  expect(close).toHaveBeenCalledOnce()
})

beforeEach(() => {
  let id = 0
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:' + ++id, revokeObjectURL: vi.fn() })
})
afterEach(() => { vi.unstubAllGlobals() })

test('skips an undecodable cover and can close the comic', async () => {
  render(<ReaderPage />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Book.cbz')] } })
  const cover = await screen.findByRole('img', { name: 'Page 1 of 10' })
  fireEvent.error(cover)
  expect(screen.getByRole('alert')).toHaveTextContent(/page 1/i)
  await userEvent.click(screen.getByRole('button', { name: 'Skip page' }))
  expect(await screen.findByRole('img', { name: 'Page 2 of 10' })).toHaveAttribute('src', 'blob:2')
  await userEvent.click(screen.getByRole('button', { name: 'Close comic' }))
  expect(screen.queryByRole('img')).toBeNull()
  expect(screen.getByRole('heading', { name: 'Comic Reader' })).toBeVisible()
})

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
  const original = await screen.findByRole('img')
  expect(screen.getByText('Original.cbz')).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: 'Open CBZ' }))
  expect(picker).toHaveBeenCalledOnce()
  expect(screen.getByRole('img')).toBe(original)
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

test('preserves selection through layout changes and mirrors manga keys and page order', async () => {
  render(<ReaderPage />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Book.cbz')] } })
  const images = () => screen.getAllByRole('img').map(img => img.getAttribute('alt'))
  await screen.findByRole('img')
  const paired = screen.getByRole('button', { name: 'Two pages' })
  await userEvent.click(paired)
  expect(images()).toEqual(['Page 1 of 10'])
  await userEvent.keyboard('{ArrowRight}')
  expect(images()).toEqual(['Page 2 of 10', 'Page 3 of 10'])
  await userEvent.click(screen.getByRole('button', { name: 'Right to left' }))
  expect(images()).toEqual(['Page 3 of 10', 'Page 2 of 10'])
  await userEvent.keyboard('{ArrowLeft}')
  expect(images()).toEqual(['Page 5 of 10', 'Page 4 of 10'])
  fireEvent.change(screen.getByRole('slider'), { target: { value: '9' } })
  await screen.findByRole('img', { name: 'Page 9 of 10' })
  await userEvent.click(paired)
  expect(images()).toEqual(['Page 9 of 10'])
  await userEvent.click(paired)
  await userEvent.keyboard('{ArrowLeft}')
  expect(images()).toEqual(['Page 10 of 10'])
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  await userEvent.keyboard('{ArrowRight}')
  expect(images()).toEqual(['Page 9 of 10', 'Page 8 of 10'])
})

test('keeps the opening action inside the main reading area', () => {
  render(<ReaderPage />)
  expect(screen.getByRole('main')).toContainElement(screen.getByRole('button', { name: 'Open CBZ' }))
})

test('turns pages by keyboard, buttons, edge clicks and slider without crossing boundaries', async () => {
  render(<ReaderPage />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Book.cbz')] } })
  const at = (page: number) => screen.findByRole('img', { name: `Page ${page} of 10` })
  await at(1)
  const previous = screen.getByRole('button', { name: 'Previous page' })
  const next = screen.getByRole('button', { name: 'Next page' })
  expect(previous).toBeDisabled()
  await userEvent.keyboard('{ArrowLeft}{ArrowRight}')
  await at(2)
  await userEvent.click(next)
  await at(3)
  await userEvent.click(previous)
  await at(2)
  await userEvent.click(screen.getByRole('button', { name: 'Turn forward' }))
  await at(3)
  await userEvent.click(screen.getByRole('button', { name: 'Turn back' }))
  await at(2)
  const slider = screen.getByRole('slider', { name: 'Page' })
  fireEvent.change(slider, { target: { value: '10' } })
  await at(10)
  expect(next).toBeDisabled()
  await userEvent.keyboard('{ArrowRight}{ArrowLeft}')
  await at(9)
  slider.focus()
  expect(fireEvent.keyDown(slider, { key: 'ArrowLeft' })).toBe(true)
  expect(slider).toHaveValue('9')
})
