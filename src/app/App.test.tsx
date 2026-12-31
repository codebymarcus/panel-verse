import { StrictMode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { openArchive } from '@/lib/archive/archive'
import { savePosition } from '@/lib/storage/progress'
import { App } from './App'

vi.mock('./open-book', () => ({
  openBook: async (linkedBookId: string, { file }: { file: File }) => ({ linkedBookId, file }),
}))
vi.mock('@/lib/archive/archive', () => ({ openArchive: vi.fn() }))
vi.mock('@/lib/storage/catalog', () => ({ recordDisplay: async () => {}, readBooks: async () => [] }))
vi.mock('@/lib/storage/db', () => ({
  openDb: async () => ({ close: vi.fn() }),
  resolveBook: async () => 'a',
}))
vi.mock('@/lib/storage/progress', () => ({
  libraryPages: async () => new Map(), loadPosition: async () => null, savePosition: vi.fn(async () => {}),
}))
afterEach(() => {
  history.replaceState(null, '')
  vi.unstubAllGlobals()
})

test('refresh reopens the displayed drop and Back to Library clears the tab', async () => {
  vi.mocked(openArchive).mockResolvedValue({ count: 3, close: vi.fn(), page: async () => new Blob() })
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
  vi.mocked(openArchive).mockResolvedValue({ count: 3, close, page: async () => new Blob() })
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:cover', revokeObjectURL: vi.fn() })
  const file = new File([], 'Test.cbz')
  vi.stubGlobal('showOpenFilePicker', async () => [{ getFile: async () => file }])
  const user = userEvent.setup()
  render(<StrictMode><App /></StrictMode>)
  await user.click(await screen.findByRole('button', { name: 'Open CBZ' }))
  for (const visit of [1, 2]) {
    if (visit === 2) fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [file] } })
    fireEvent.load(await screen.findByAltText('Page 1 of 3'))
    await user.click(screen.getByRole('button', { name: 'Back to Library' }))
    expect(screen.getByRole('heading', { name: 'Library' })).toBeVisible()
    expect(openArchive).toHaveBeenCalledTimes(visit)
    expect(close).toHaveBeenCalledTimes(visit)
    expect(savePosition).toHaveBeenCalledTimes(visit)
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(visit)
  }
})

test('offers a local comic even when storage is unavailable', async () => {
  render(<App />)
  expect(await screen.findByRole('button', { name: 'Open CBZ' })).toBeVisible()
})
