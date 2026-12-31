import { useEffect, useRef, useState } from 'react'
import { listBookmarks, toggleBookmark } from '@/lib/storage/bookmarks'
import styles from './ReaderPage.module.scss'

export type BookmarkProps = {
  bookId: string
  count: number
  visible: number[]
  jump(index: number): void
}

export function BookmarkList({ bookId, count, visible, jump, onClose }: BookmarkProps & { onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [saved, setSaved] = useState<number[]>([])
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    dialog.current?.showModal()
    let active = true
    void listBookmarks(bookId).then(indices => {
      if (active) {
        setSaved(indices)
        setBusy(false)
      }
    }, () => {
      if (active) setError('Could not load bookmarks. Close and reopen to try again.')
    })
    return () => { active = false }
  }, [bookId])

  async function toggle(index: number) {
    setBusy(true)
    setError('')
    try {
      await toggleBookmark(bookId, index)
      setSaved(await listBookmarks(bookId))
    } catch {
      setError('Could not update bookmarks. Reopen to check your saved pages.')
    } finally { setBusy(false) }
  }

  return <dialog ref={dialog} className={styles.bookmarks} aria-label="Bookmarks" onClose={onClose}>
    <header>
      <h2>Bookmarks</h2>
      <button onClick={() => dialog.current?.close()}>Close</button>
    </header>
    {error && <p role="alert">{error}</p>}
    <div>
      {visible.map(index => <button key={index} disabled={busy}
        aria-pressed={saved.includes(index)} onClick={() => void toggle(index)}>
        {saved.includes(index) ? 'Bookmarked' : 'Bookmark'} page {index + 1}
      </button>)}
    </div>
    <h3>Saved pages</h3>
    {!saved.length && !error && <p>{busy ? 'Loading…' : 'No bookmarks yet.'}</p>}
    <ul>
      {saved.map(index => {
        const valid = Number.isSafeInteger(index) && index >= 0 && index < count
        return <li key={index}>
          <button disabled={!valid} onClick={() => {
            dialog.current?.close()
            jump(index)
          }}>Page {index + 1}{!valid && ' · Unavailable'}</button>
          <button aria-label={`Remove bookmark for page ${index + 1}`} disabled={busy}
            onClick={() => void toggle(index)}>Remove</button>
        </li>
      })}
    </ul>
  </dialog>
}
