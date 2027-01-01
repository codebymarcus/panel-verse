import { comicTitle } from '@/lib/pages/formats'
import { useEffect, useRef, useState } from 'react'
import { updateBook, type Book } from '@/lib/storage/catalog'
import { openDb } from '@/lib/storage/db'
import { removeBook } from '../api/import'
import styles from './LibraryPage.module.scss'

type Props = { book: Book; onClose(): void; onSaved(): void }

export function EditBook({ book, onClose, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  async function remove() {
    const path = book.relativePath ?? book.name
    const sync = book.rootId ? ' A folder rescan or startup sync can add it again.' : ''
    if (!window.confirm(`Remove “${path}” from your library? This permanently deletes its local reading history, statistics, progress, bookmarks and edits. The original file stays on disk.${sync}`)) return
    setSaving(true)
    setError('')
    try {
      await removeBook(book.bookId)
      onSaved()
      dialog.current?.close()
    } catch {
      setError('Could not remove this comic. Please try again.')
      setSaving(false)
    }
  }

  async function save(data: FormData) {
    const value = (key: string) => data.get(key)?.toString().trim() || undefined
    const volume = value('volume')
    setSaving(true)
    setError('')
    try {
      const db = await openDb()
      try {
        await updateBook(db, book.bookId, {
          manualTitle: value('title'), manualSeries: value('series'),
          manualVolume: volume ? Number(volume) : undefined,
        })
      } finally { db.close() }
      onSaved()
      dialog.current?.close()
    } catch {
      setError('Could not save changes. Please try again.')
      setSaving(false)
    }
  }

  return <dialog ref={dialog} className={styles.editor} aria-label="Edit comic"
    onCancel={event => { if (saving) event.preventDefault() }} onClose={onClose}>
    <form onSubmit={event => {
      event.preventDefault()
      void save(new FormData(event.currentTarget))
    }}>
      <h2>Edit comic</h2>
      <small>{book.relativePath ?? book.name}</small>
      <label>Title<input name="title" defaultValue={book.manualTitle} placeholder={comicTitle(book.name)} /></label>
      <label>Series<input name="series" defaultValue={book.manualSeries} placeholder={book.inferredSeries ?? 'Unassigned'} /></label>
      <label>Volume or chapter order<input name="volume" type="number" min="0" max={Number.MAX_SAFE_INTEGER}
        step="any" defaultValue={book.manualVolume} placeholder={book.inferredVolume?.toString() ?? 'Unassigned'} /></label>
      <small>Leave a field blank to use its suggested value.</small>
      {error && <p role="alert">{error}</p>}
      <footer>
        <button type="button" disabled={saving} className={styles.secondary} onClick={() => {
          dialog.current?.querySelectorAll('input').forEach(input => { input.value = '' })
        }}>Reset all</button>
        <button type="button" disabled={saving} className={styles.secondary} onClick={() => dialog.current?.close()}>Cancel</button>
        <button disabled={saving}>Save</button>
      </footer>
      <button type="button" disabled={saving} className={styles.removeBook}
        onClick={() => void remove()}>Remove from library</button>
    </form>
  </dialog>
}
