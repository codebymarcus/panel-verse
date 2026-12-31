import { useEffect, useRef, useState } from 'react'
import { updateBook, type Book } from '@/lib/storage/catalog'
import { openDb } from '@/lib/storage/db'
import styles from './LibraryPage.module.scss'

type Props = { book: Book; onClose(): void; onSaved(): void }

export function EditBook({ book, onClose, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  async function save(data: FormData) {
    const value = (key: string) => data.get(key)?.toString().trim() || undefined
    const volume = value('volume')
    setSaving(true)
    setError(false)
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
      setError(true)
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
      <label>Title<input name="title" defaultValue={book.manualTitle} placeholder={book.name.replace(/\.cbz$/i, '')} /></label>
      <label>Series<input name="series" defaultValue={book.manualSeries} placeholder={book.inferredSeries ?? 'Unassigned'} /></label>
      <label>Volume or chapter order<input name="volume" type="number" min="0" max={Number.MAX_SAFE_INTEGER}
        step="any" defaultValue={book.manualVolume} placeholder={book.inferredVolume?.toString() ?? 'Unassigned'} /></label>
      <small>Leave a field blank to use its suggested value.</small>
      {error && <p role="alert">Could not save changes. Please try again.</p>}
      <footer>
        <button type="button" disabled={saving} className={styles.secondary} onClick={() => {
          dialog.current?.querySelectorAll('input').forEach(input => { input.value = '' })
        }}>Reset all</button>
        <button type="button" disabled={saving} className={styles.secondary} onClick={() => dialog.current?.close()}>Cancel</button>
        <button disabled={saving}>Save</button>
      </footer>
    </form>
  </dialog>
}
