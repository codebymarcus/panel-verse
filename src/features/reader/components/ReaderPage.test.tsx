import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ReaderPage } from './ReaderPage'
import { resolveBook } from '@/lib/storage/db'
import { finishBook, loadPosition, savePosition } from '@/lib/storage/progress'
vi.mock('@/lib/storage/catalog', () => ({ recordDisplay: async () => {} }))

vi.mock('@/lib/storage/db', () => ({
  resolveBook: vi.fn(async () => 'book-id'),
  openDb: async () => ({ close: vi.fn() }),
}))
vi.mock('@/lib/storage/progress', () => ({
  finishBook: vi.fn(async () => 'Edited title'), restartBook: vi.fn(async () => 'Edited title'),
  loadPosition: vi.fn(async () => null), savePosition: vi.fn(async () => {}),
}))

test('reopens at the saved page without overwriting it with the cover', async () => {
  vi.mocked(loadPosition).mockResolvedValueOnce({ bookId: 'book-id', index: 7, offset: 0 })
  render(<ReaderPage />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Book.cbz')] } })
  expect(await screen.findByAltText('Page 8 of 10')).toBeInTheDocument()
  fireEvent.load(screen.getByAltText('Page 8 of 10'))
  fireEvent.load(await screen.findByAltText('Page 9 of 10'))
  expect(savePosition).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Next page' }))
  expect(savePosition).toHaveBeenCalledWith({ bookId: 'book-id', index: 9, offset: 0 }, expect.anything())
})

const close = vi.fn()
vi.mock('@/lib/archive/archive', () => ({
  openArchive: async (file: File) => {
    if (file.name === 'locked.cbz') throw new Error('Encrypted CBZ. Choose an unencrypted copy.')
    return { count: 10, close, page: async () => new Blob() }
  },
}))

test('keeps the comic readable if local storage fails', async () => {
  vi.mocked(resolveBook).mockRejectedValueOnce(new Error('Unavailable'))
  render(<ReaderPage />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Book.cbz')] } })
  expect(await screen.findByRole('alert')).toHaveTextContent('You can still read this file')
  expect(await screen.findByAltText('Page 1 of 10')).toBeInTheDocument()
})

test('reports the indexed page count and closes the archive on unmount', async () => {
  const { unmount } = render(<ReaderPage />)
  const build = screen.getByText(/^v\d+\.\d+\.\d+ · (?:[a-f0-9]{7}|local)$/)
  expect(build).toBeVisible()
  const label = build.textContent!
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Book.cbz')] } })
  expect(await screen.findByText('10 pages')).toBeVisible()
  expect(screen.getByText(label)).toBeVisible()
  unmount()
  expect(close).toHaveBeenCalledOnce()
})

beforeEach(() => {
  close.mockClear()
  vi.mocked(savePosition).mockClear()
  let id = 0
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:' + ++id, revokeObjectURL: vi.fn() })
})
afterEach(() => { vi.unstubAllGlobals() })

test('scrubbing and held arrows do not finish a comic, explicit RTL forward does, even without a cover', async () => {
  const back = vi.fn()
  render(<ReaderPage onBack={back} prefs={{ rtl: true, mode: 'single', fit: 'screen' }} />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Book.cbz')] } })
  await screen.findByRole('img')
  async function lastPage() {
    fireEvent.change(screen.getByRole('slider'), { target: { value: '10' } })
    fireEvent.load(await screen.findByAltText('Page 10 of 10'))
  }
  await lastPage()
  fireEvent.keyDown(window, { key: 'ArrowLeft', repeat: true })
  expect(finishBook).not.toHaveBeenCalled()
  fireEvent.keyDown(window, { key: 'ArrowLeft' })
  expect(await screen.findByText('Edited title')).toBeVisible()
  expect(screen.getAllByRole('heading', { name: 'End of Book' })).toHaveLength(1)
  expect(screen.queryByRole('slider')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Read Again' }))
  expect(await screen.findByAltText('Page 1 of 10')).toBeInTheDocument()
  await lastPage()
  await userEvent.click(screen.getByRole('button', { name: 'Finish reading' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Back to Library' }))
  expect(back).toHaveBeenCalledOnce()
})

test('shows one loading indicator until the entire spread is ready', async () => {
  render(<ReaderPage />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Book.cbz')] } })
  const cover = await screen.findByRole('img')
  const spinner = () => screen.queryByRole('status', { name: 'Loading page' })
  expect(spinner()).toBeEmptyDOMElement()
  fireEvent.load(cover)
  expect(spinner()).toBeNull()
  await userEvent.keyboard('{ArrowRight}')
  const [left, right] = screen.getAllByRole('img')
  expect(spinner()).toBeVisible()
  fireEvent.load(right)
  expect(spinner()).toBeVisible()
  fireEvent.load(left)
  expect(spinner()).toBeNull()
})

test('skips an undecodable cover and can close the comic', async () => {
  render(<ReaderPage />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Book.cbz')] } })
  const cover = await screen.findByRole('img', { name: 'Page 1 of 10' })
  fireEvent.error(cover)
  expect(screen.queryByRole('status', { name: 'Loading page' })).toBeNull()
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
  expect(paired).toHaveAttribute('aria-pressed', 'true')
  expect(images()).toEqual(['Page 1 of 10'])
  await userEvent.keyboard('{ArrowRight}')
  expect(images()).toEqual(['Page 2 of 10', 'Page 3 of 10'])
  await userEvent.click(screen.getByRole('button', { name: 'Right to left' }))
  expect(images()).toEqual(['Page 3 of 10', 'Page 2 of 10'])
  await userEvent.keyboard('{ArrowLeft}')
  expect(images()).toEqual(['Page 5 of 10', 'Page 4 of 10'])
  fireEvent.change(screen.getByRole('slider'), { target: { value: '9' } })
  await screen.findByRole('img', { name: 'Page 9 of 10' })
  await userEvent.click(screen.getByRole('button', { name: 'Single page' }))
  expect(paired).toHaveAttribute('aria-pressed', 'false')
  expect(images()).toEqual(['Page 9 of 10'])
  await userEvent.click(paired)
  await userEvent.keyboard('{ArrowLeft}')
  expect(images()).toEqual(['Page 10 of 10'])
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  await userEvent.keyboard('{ArrowRight}')
  expect(images()).toEqual(['Page 9 of 10', 'Page 8 of 10'])
})

test('a wide page fills the viewport alone and the next two portraits pair up', async () => {
  render(<ReaderPage />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Wide.cbz')] } })
  const at = (n: number) => screen.findByRole('img', { name: `Page ${n} of 10` })
  const images = () => screen.getAllByRole('img').map(img => img.getAttribute('alt'))
  await at(1)
  await userEvent.keyboard('{ArrowRight}{ArrowRight}')
  const wide = await at(4)
  Object.defineProperties(wide, { naturalWidth: { value: 1200 }, naturalHeight: { value: 800 } })
  fireEvent.load(wide)
  await at(4)
  expect(images()).toEqual(['Page 4 of 10'])
  await userEvent.keyboard('{ArrowRight}')
  expect(images()).toEqual(['Page 5 of 10', 'Page 6 of 10'])
  await userEvent.keyboard('{ArrowLeft}')
  expect(images()).toEqual(['Page 4 of 10'])
  await userEvent.keyboard('{ArrowLeft}')
  expect(images()).toEqual(['Page 2 of 10', 'Page 3 of 10'])
})

test('a landscape in the second slot leaves the preceding portrait reachable', async () => {
  render(<ReaderPage />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Mixed.cbz')] } })
  await screen.findByRole('img')
  await userEvent.keyboard('{ArrowRight}')
  const wide = await screen.findByRole('img', { name: 'Page 3 of 10' })
  Object.defineProperties(wide, { naturalWidth: { value: 900 }, naturalHeight: { value: 600 } })
  fireEvent.load(wide)
  expect(await screen.findByRole('img')).toHaveAttribute('alt', 'Page 2 of 10')
  await userEvent.keyboard('{ArrowRight}')
  expect(screen.getByRole('img')).toHaveAttribute('alt', 'Page 3 of 10')
  await userEvent.keyboard('{ArrowLeft}')
  expect(screen.getByRole('img')).toHaveAttribute('alt', 'Page 2 of 10')
})

test('fit selection and zoom controls reset to the selected preset', async () => {
  render(<ReaderPage />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Book.cbz')] } })
  await screen.findByRole('img')
  const fit = screen.getByRole('combobox', { name: 'Fit' })
  const reset = screen.getByRole('button', { name: 'Reset zoom' })
  expect(fit).toHaveValue('screen')
  await userEvent.selectOptions(fit, 'width')
  await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
  expect(reset).toHaveTextContent('125%')
  await userEvent.click(reset)
  expect(reset).toHaveTextContent('100%')
  expect(fit).toHaveValue('width')
  await userEvent.click(screen.getByRole('button', { name: 'Zoom out' }))
  expect(reset).toHaveTextContent('75%')
  await userEvent.selectOptions(fit, 'height')
  expect(reset).toHaveTextContent('100%')
  fireEvent.wheel(screen.getByRole('button', { name: 'Turn forward' }), { ctrlKey: true, deltaY: -120 })
  expect(reset).toHaveTextContent('110%')
})

test('small pinch events accumulate smoothly and reverse without changing the fit', async () => {
  render(<ReaderPage />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Book.cbz')] } })
  const page = await screen.findByRole('img')
  const reset = screen.getByRole('button', { name: 'Reset zoom' })
  for (let i = 0; i < 10; i++) {
    expect(fireEvent.wheel(page, { ctrlKey: true, deltaY: -1, cancelable: true })).toBe(false)
  }
  expect(reset).toHaveTextContent(/^101%$/)
  fireEvent.wheel(page, { metaKey: true, deltaY: 10 })
  expect(reset).toHaveTextContent(/^100%$/)
  fireEvent.wheel(page, { ctrlKey: true, deltaY: 3, deltaMode: 1 })
  expect(reset).toHaveTextContent(/^95%$/)
  expect(screen.getByRole('combobox', { name: 'Fit' })).toHaveValue('screen')
})

test('a double-click through the edge control zooms without turning or firing a delayed click', async () => {
  render(<ReaderPage />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Book.cbz')] } })
  const cover = await screen.findByRole('img')
  vi.spyOn(cover, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
  const edge = screen.getByRole('button', { name: 'Turn forward' })
  const reset = screen.getByRole('button', { name: 'Reset zoom' })
  vi.useFakeTimers()
  try {
    fireEvent.click(edge, { detail: 1 })
    fireEvent.click(edge, { detail: 2 })
    fireEvent.doubleClick(edge, { clientX: 750, clientY: 200 })
    vi.advanceTimersByTime(600)
    expect(reset).toHaveTextContent('200%')
    expect(cover).toBeInTheDocument()
    fireEvent.doubleClick(cover, { clientX: 400, clientY: 200 })
    expect(reset).toHaveTextContent('100%')
  } finally {
    vi.useRealTimers()
  }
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
  await userEvent.click(screen.getByRole('button', { name: 'Single page' }))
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
