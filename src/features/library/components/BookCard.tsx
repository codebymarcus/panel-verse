import { useState } from 'react'
import { pick, reopen, type Source } from '@/lib/files/source'
import type { Book } from '@/lib/storage/catalog'
import { useCover } from '../hooks/use-cover'
import { getCover } from '../api/covers'
import styles from './LibraryPage.module.scss'

type Props = {
  book: Book
  disabled: boolean
  onOpen(source: Source): void
}

export function BookCard({ book, disabled, onOpen }: Props) {
  const { ref, url } = useCover(book)
  const [error, setError] = useState('')
  const [opening, setOpening] = useState(false)
  const missing = book.availability === 'missing'
  const locate = missing || !book.handle || !!error
  const title = book.title ?? book.name
  const label = locate ? 'Locate' : 'Read'

  async function open() {
    setOpening(true)
    try {
      const source = !locate && book.handle ? await reopen(book.handle) : await pick()
      if (!source) return
      if (locate) {
        const same = source.handle && book.handle &&
          await source.handle.isSameEntry(book.handle).catch(() => false)
        if (!same && !window.confirm(`Link “${source.file.name}” to “${book.name}” and keep its reading progress?`)) return
        if (!source.handle) await getCover(book, new AbortController().signal, source.file)
      }
      onOpen({ ...source, linkedBookId: book.bookId })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Choose Locate to select the original comic.')
    } finally {
      setOpening(false)
    }
  }

  return (
    <li>
      <button ref={ref} className={styles.card} disabled={disabled || opening}
        aria-label={`${label} ${title}`} title={book.name} onClick={() => void open()}>
        <span className={styles.cover}>
          {url ? <img src={url} alt="" /> : <span className={styles.placeholder}>
            <svg viewBox="0 0 48 48" width="42" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M5 7l19 4 19-4v31l-19 4-19-4zM24 11v31M10 14l9 2v10l-9-2zM29 16l9-2m-9 9 9-2m-9 9 9-2"/>
            </svg>
            {url === null ? 'Cover unavailable' : 'Loading cover…'}
          </span>}
        </span>
        <strong>{title}</strong>
        <span className={styles.action}>{missing && 'Missing · '}{opening ? 'Opening…' : label} →</span>
      </button>
      {error && <p role="alert">{error}</p>}
    </li>
  )
}
