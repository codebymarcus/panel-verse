import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, expect, test, vi } from 'vitest'
import { openDb } from '@/lib/storage/db'
import { readBooks, writeBook } from '@/lib/storage/catalog'
import { EditBook } from './EditBook'

// jsdom does not implement native dialog methods.
HTMLDialogElement.prototype.showModal = function () { this.open = true }
HTMLDialogElement.prototype.close = function () { this.open = false }

afterEach(() => vi.unstubAllGlobals())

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
