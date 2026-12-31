import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, expect, test, vi } from 'vitest'
import { openDb } from '@/lib/storage/db'
import { readBooks, writeBook } from '@/lib/storage/catalog'
import { EditBook } from './EditBook'

// jsdom does not implement native dialog methods.
HTMLDialogElement.prototype.showModal = function () { this.open = true }
HTMLDialogElement.prototype.close = function () { this.open = false }

afterEach(() => vi.unstubAllGlobals())

test('removal warns about data loss and waits for confirmation', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.stubGlobal('IDBKeyRange', IDBKeyRange)
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true)
  vi.stubGlobal('confirm', confirm)
  const db = await openDb()
  const book = { bookId: 'a', name: '01.cbz', rootId: 'folder', createdAt: 1, lastModified: 1, size: 1 }
  await writeBook(db, book)
  const user = userEvent.setup()
  const onSaved = vi.fn()
  render(<EditBook book={book} onSaved={onSaved} onClose={vi.fn()} />)
  const button = screen.getByText('Remove from library')
  await user.click(button)
  expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/01.cbz.*history.*bookmarks.*original file.*rescan/))
  expect(await readBooks(db)).toHaveLength(1)
  expect(onSaved).not.toHaveBeenCalled()
  await user.click(button)
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
  expect(await readBooks(db)).toEqual([])
  db.close()
})

test('save trims edits and reset clears overrides without changing the original title', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  const db = await openDb()
  const book = { bookId: 'a', name: '01.cbz', createdAt: 1, lastModified: 1, size: 1 }
  await writeBook(db, book)
  const user = userEvent.setup()
  const onSaved = vi.fn()
  const props = { onSaved, onClose: vi.fn() }
  const view = render(<EditBook book={book} {...props} />)
  await user.type(screen.getByLabelText('Title'), ' First ')
  await user.type(screen.getByLabelText('Series'), 'Orbit')
  await user.type(screen.getByLabelText(/order/), '7')
  await user.click(screen.getByText('Save'))
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
  const [saved] = await readBooks(db)
  expect(saved).toMatchObject({ title: '01', manualTitle: 'First', manualSeries: 'Orbit', manualVolume: 7 })
  view.unmount()
  render(<EditBook book={saved} {...props} />)
  await user.click(screen.getByText('Reset all'))
  await user.click(screen.getByText('Save'))
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(2))
  expect(await readBooks(db)).toMatchObject([{ title: '01', manualTitle: undefined, manualSeries: undefined, manualVolume: undefined }])
  db.close()
})
