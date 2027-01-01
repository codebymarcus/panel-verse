import { StrictMode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { openPageSource } from '@/lib/pages/source'
import { savePosition } from '@/lib/storage/progress'
import { App } from './App'
import { resumeBook } from './open-book'

vi.mock('./open-book', () => ({
  resumeBook: vi.fn(async () => null),
  openBook: async (linkedBookId: string, { file }: { file: File }) => ({ linkedBookId, file }),
}))
vi.mock('@/lib/pages/source', () => ({ openPageSource: vi.fn() }))
vi.mock('@/lib/storage/catalog', () => ({ recordDisplay: async () => {}, readBooks: async () => [] }))
vi.mock('@/lib/storage/db', () => ({
  openDb: async () => ({ close: vi.fn() }),
  resolveBook: async () => 'a',
}))
vi.mock('@/lib/storage/progress', () => ({
  libraryPages: async () => new Map(), loadPosition: async () => null, savePosition: vi.fn(async () => {}),
}))
afterEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  history.replaceState(null, '')
  vi.unstubAllGlobals()
})

test('fresh launch remembers only displayed pages and refreshing the library stays there', async () => {
  const file = new File([], 'Last.cbz')
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:page', revokeObjectURL: vi.fn() })
  vi.mocked(openPageSource).mockResolvedValue({ count: 3, close: vi.fn(), page: async () => new Blob() })
  const first = render(<App />)
  fireEvent.drop(await screen.findByRole('main'), { dataTransfer: { files: [file] } })
  const page = await screen.findByAltText('Page 1 of 3')
  expect(localStorage.getItem('panel-verse:lastDisplayedComic')).toBeNull()
  fireEvent.load(page)
  expect(localStorage.getItem('panel-verse:lastDisplayedComic')).toBe('a')
  vi.mocked(openPageSource).mockRejectedValueOnce(Error('Broken archive'))
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [new File([], 'Bad.cbz')] } })
  await screen.findByText('Broken archive')
  first.unmount()
  history.replaceState(null, '')
  vi.mocked(resumeBook).mockResolvedValueOnce({ file, linkedBookId: 'a' })
  const next = render(<App />)
  await screen.findByAltText('Page 1 of 3')
  expect(resumeBook).toHaveBeenCalledWith('a')
  await userEvent.click(screen.getByRole('button', { name: 'Back to Library' }))
  next.unmount()
  vi.stubGlobal('performance', { getEntriesByType: () => [{ type: 'reload' }], now: () => 0 })
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Library' })).toBeVisible()
  expect(resumeBook).toHaveBeenCalledOnce()
})

test('refresh reopens the displayed drop and Back to Library clears the tab', async () => {
  vi.mocked(openPageSource).mockResolvedValue({ count: 3, close: vi.fn(), page: async () => new Blob() })
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:cover', revokeObjectURL: vi.fn() })
  const file = new File(['comic'], 'Dropped.cbz')
  const first = render(<App />)
  fireEvent.drop(await screen.findByRole('main'), { dataTransfer: { files: [file] } })
  const page = await screen.findByAltText('Page 1 of 3')
  expect(history.state).toBeNull()
  fireEvent.load(page)
  expect(history.state).toMatchObject({ reader: { bookId: 'a', file } })
  first.unmount()
  vi.stubGlobal('performance', { getEntriesByType: () => [{ type: 'reload' }], now: () => 0 })
  render(<StrictMode><App /></StrictMode>)
  fireEvent.load(await screen.findByAltText('Page 1 of 3'))
  expect(screen.getByText('Dropped.cbz')).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: 'Back to Library' }))
  expect(history.state.reader).toBeUndefined()
})

test('opening from Library and returning releases each session without duplicate saves', async () => {
  const close = vi.fn()
  vi.mocked(openPageSource).mockResolvedValue({ count: 3, close, page: async () => new Blob() })
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:cover', revokeObjectURL: vi.fn() })
  const file = new File([], 'Test.cbz')
  vi.stubGlobal('showOpenFilePicker', async () => [{ getFile: async () => file }])
  const user = userEvent.setup()
  render(<StrictMode><App /></StrictMode>)
  await user.click(await screen.findByRole('button', { name: 'Open comic' }))
  for (const visit of [1, 2]) {
    if (visit === 2) fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [file] } })
    fireEvent.load(await screen.findByAltText('Page 1 of 3'))
    await user.click(screen.getByRole('button', { name: 'Back to Library' }))
    expect(screen.getByRole('heading', { name: 'Library' })).toBeVisible()
    expect(openPageSource).toHaveBeenCalledTimes(visit)
    expect(close).toHaveBeenCalledTimes(visit)
    expect(savePosition).toHaveBeenCalledTimes(visit)
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(visit)
  }
})

test('offers a local comic even when storage is unavailable', async () => {
  render(<App />)
  expect(await screen.findByRole('button', { name: 'Open comic' })).toBeVisible()
})
