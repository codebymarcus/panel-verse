import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { LibraryPage } from './LibraryPage'
import { libraryBooks } from '../api/import'
import { libraryPages } from '@/lib/storage/progress'

vi.mock('../hooks/use-cover', () => ({ useCover: () => ({ url: 'blob:preview' }) }))
vi.mock('../hooks/use-sync', () => ({
  useSync: () => ({ ready: true, roots: ['one', 'two'].map(rootId => ({ rootId, name: 'Issues' })), automatic: false }),
}))
vi.mock('@/lib/storage/progress', () => ({ libraryPages: vi.fn(async () => new Map()) }))
vi.mock('../api/import', () => ({
  libraryBooks: vi.fn(async () => ['one', 'one', 'one', 'one', 'two', undefined].map((rootId, i) =>
    ({ rootId, importedAt: 1, handle: {}, name: 'Issue ' + i, bookId: String(i) }))),
}))

function Library() {
  const [folderId, onFolder] = useState<string>()
  return <LibraryPage folderId={folderId} onFolder={onFolder}
    openBook={vi.fn()} onImport={vi.fn()} onOpen={vi.fn()} />
}

test('direct reads join positions by ID and completed books only appear in history', async () => {
  const base = { name: 'Issue.cbz', createdAt: 1, lastModified: 1, size: 1,
    availability: 'unknown' as const, favorite: false }
  vi.mocked(libraryBooks).mockResolvedValueOnce([
    { ...base, bookId: 'a', title: 'Alpha', openedAt: 3, pageCount: 10 },
    { ...base, bookId: 'b', title: 'Beta', openedAt: 4, completedAt: 2 },
  ])
  vi.mocked(libraryPages).mockResolvedValueOnce(new Map([['b', 9], ['a', 7]]))
  render(<Library />)
  const continuing = within(await screen.findByRole('region', { name: /Continue Reading/ }))
  expect(continuing.getByText(/Page 7 of 10/)).toBeVisible()
  expect(continuing.queryByText('Beta')).toBeNull()
  const recent = within(screen.getByRole('region', { name: /Recently Opened/ }))
  expect(recent.getByText('Finished')).toBeVisible()
  expect(recent.getByText('CBZ · Page 9')).toBeVisible()
  expect(recent.getAllByRole('button', { name: /^Locate/ })[0]).toHaveAccessibleName('Locate Beta')
  expect(screen.queryByRole('list', { name: 'Imported comics' })).toBeNull()
})

test('missing files retain their reading status and the last page alone is not finished', async () => {
  const base = { createdAt: 1, lastModified: 1, size: 1, importedAt: 1, pageCount: 10,
    favorite: false, availability: 'unknown' as const }
  vi.mocked(libraryBooks).mockResolvedValueOnce([
    { ...base, bookId: 'a', name: 'Lost', title: 'Lost', availability: 'missing', completedAt: 1, favorite: true },
    { ...base, bookId: 'b', name: 'Last', title: 'Last' },
    { ...base, bookId: 'c', name: 'New', title: 'New' },
  ])
  vi.mocked(libraryPages).mockResolvedValueOnce(new Map([['b', 10]]))
  render(<Library />)
  const cards = within(await screen.findByRole('list', { name: 'Imported comics' }))
  expect(cards.getByRole('button', { name: 'Locate Lost' })).toHaveAccessibleDescription(/Missing.*Finished/)
  expect(cards.getByRole('button', { name: 'Locate Last' })).toHaveAccessibleDescription(/Reading.*Page 10 of 10/)
  expect(cards.getByRole('button', { name: 'Locate New' })).toHaveAccessibleDescription(/Unread/)
  expect(cards.getByRole('button', { name: 'Favorite Lost', pressed: true })).toBeVisible()
  expect(cards.getByRole('button', { name: 'Edit Lost' })).toBeVisible()
})

test('returning to an empty result set restores the query and focuses search', async () => {
  render(<LibraryPage onFolder={vi.fn()} openBook={vi.fn()} onImport={vi.fn()} onOpen={vi.fn()}
    context={{ query: { text: 'Removed', favorites: true, status: 'all' }, view: 'list',
      limit: 48, bookId: 'removed', top: 200 }} />)
  const search = await screen.findByRole('searchbox')
  expect(search).toHaveValue('Removed')
  expect(search).toHaveFocus()
  expect(screen.getByRole('button', { name: 'Favorites', pressed: true })).toBeVisible()
})

test('search spans folders at home, stays scoped inside a folder and clears without losing the folder', async () => {
  const user = userEvent.setup()
  render(<Library />)
  const search = await screen.findByRole('searchbox')
  await user.type(search, 'issue 4')
  expect(screen.getByRole('button', { name: 'Read Issue 4' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Clear filters' }))
  await user.click(screen.getByRole('button', { name: /Issues 4 comics/ }))
  await user.type(screen.getByRole('searchbox'), 'issue 4')
  expect(screen.getByText(/No matching comics/)).toBeVisible()
  expect(screen.queryByText(/Your library is empty/)).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(screen.getAllByRole('button', { name: /^Read Issue/ })).toHaveLength(4)
})

test('keyboard view switch preserves comic order and persists across visits', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<Library />)
  await user.click(await screen.findByRole('button', { name: /Issues 4 comics/ }))
  expect(screen.getByRole('button', { name: /All folders/ })).toHaveFocus()
  const titles = () => screen.getAllByRole('button', { name: /^Read Issue/ }).map(b => b.title)
  const expected = titles()
  const list = screen.getByRole('button', { name: 'List', pressed: false })
  list.focus()
  await user.keyboard('{Enter}')
  expect(list).toHaveFocus()
  expect(list).toHaveAttribute('aria-pressed', 'true')
  expect(titles()).toEqual(expected)
  unmount()
  render(<Library />)
  await user.click(await screen.findByRole('button', { name: /Issues 4 comics/ }))
  expect(screen.getByRole('button', { name: 'List', pressed: true })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Grid' }))
})

test('same-name folders stay separate and loose comics remain on the library screen', async () => {
  const user = userEvent.setup()
  render(<Library />)
  const stack = await screen.findByRole('button', { name: /Issues 4 comics/ })
  expect(within(stack).getAllByRole('presentation', { hidden: true })).toHaveLength(3)
  expect(screen.getByRole('button', { name: 'Read Issue 5' })).toBeVisible()
  await user.click(stack)
  expect(screen.getAllByRole('button', { name: /^Read Issue/ }).map(button =>
    button.getAttribute('aria-label'))).toEqual(['Read Issue 0', 'Read Issue 1', 'Read Issue 2', 'Read Issue 3'])
  await user.click(screen.getByRole('button', { name: /All folders/ }))
  await user.click(screen.getByRole('button', { name: /Issues 1 comic/ }))
  expect(screen.getByRole('button', { name: 'Read Issue 4' })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Read Issue 5' })).toBeNull()
})

test('opens a large folder in smaller batches and keeps every comic reachable', async ({ onTestFinished }) => {
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  onTestFinished(() => { vi.unstubAllGlobals() })
  localStorage.setItem('libraryView', 'grid')
  vi.mocked(libraryBooks).mockResolvedValueOnce(Array.from({ length: 48 }, (_, i) => ({
    bookId: String(i), rootId: 'one', title: 'Issue ' + i, name: 'Issue ' + i, importedAt: 1, createdAt: 1,
    lastModified: 1, size: 1, availability: 'unknown' as const, favorite: false,
  })))
  render(<Library />)
  await userEvent.click(await screen.findByRole('button', { name: 'Open Issues 48 comics' }))
  expect(screen.getByText('12 of 48 shown')).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: 'Show more comics' }))
  expect(screen.getByText('48 of 48 shown')).toBeVisible()
})
