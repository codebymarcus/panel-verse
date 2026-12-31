import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, expect, test, vi } from 'vitest'
import { toggleBookmark } from '@/lib/storage/bookmarks'
import { BookmarksButton } from './ReaderControls'

// jsdom lacks native modal dialog methods.
HTMLDialogElement.prototype.showModal = function () { this.open = true }
HTMLDialogElement.prototype.close = function () {
  this.open = false
  this.dispatchEvent(new Event('close'))
}

afterEach(() => vi.unstubAllGlobals())

test('choose either spread page, reopen in reading order and remove an unavailable page', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  const user = userEvent.setup()
  const jump = vi.fn()
  await toggleBookmark('a', 9)
  const { unmount } = render(<BookmarksButton bookId="a" count={10} visible={[2, 1]} jump={jump} />)
  const button = (name: string) => screen.getByRole('button', { name })
  await user.click(button('Bookmarks'))
  await waitFor(() => expect(button('Bookmark page 3')).toBeEnabled())
  await user.click(button('Bookmark page 3'))
  await screen.findByText('Page 3')
  await user.click(button('Bookmark page 2'))
  await screen.findByText('Page 2')
  unmount()

  render(<BookmarksButton bookId="a" count={5} visible={[0]} jump={jump} />)
  await user.click(button('Bookmarks'))
  await screen.findByText('Page 10 · Unavailable')
  expect(screen.getAllByRole('listitem').map(item => item.firstChild?.textContent))
    .toEqual(['Page 2', 'Page 3', 'Page 10 · Unavailable'])
  expect(button('Page 10 · Unavailable')).toBeDisabled()
  await user.click(button('Remove bookmark for page 10'))
  await waitFor(() => expect(screen.queryByText(/Unavailable/)).toBeNull())
  await user.click(button('Page 3'))
  expect(jump).toHaveBeenCalledWith(2)
  expect(screen.queryByRole('dialog')).toBeNull()
})
