import { useId, useState } from 'react'
import { motion } from 'framer-motion'
import type { Source } from '@/lib/files/source'
import { reconnect } from '../api/reconnect'
import type { Book } from '@/lib/storage/catalog'
import { useCover } from '../hooks/use-cover'
import { getCover } from '../api/covers'
import { seriesOf, volumeOf } from '../utils/series'
import styles from './LibraryPage.module.scss'

type Props = {
  id: string
  book: Book
  disabled: boolean
  saving: boolean
  onFavorite(): void
  onEdit(): void
  page?: number
  shared?: boolean
  reveal?: boolean
  openBook(bookId: string): Promise<Source>
  onSelect(resolve: () => Promise<Source | null>): Promise<void>
}

export function BookCard({ id, book, disabled, onSelect, openBook, shared, reveal, page, saving, onFavorite, onEdit }: Props) {
  const description = useId()
  const { ref, url } = useCover(book)
  const [loaded, setLoaded] = useState(false)
  const [entered, setEntered] = useState(false)
  const hidden = reveal && !(loaded && entered)
  const [error, setError] = useState('')
  const [opening, setOpening] = useState(false)
  const missing = book.availability === 'missing'
  const locate = missing || !book.handle || !!error
  const title = book.title ?? book.name
  const label = locate ? 'Locate' : 'Read'
  const status = missing ? 'Missing' : locate || book.availability === 'denied' ? 'Needs access'
    : book.availability === 'available' ? 'Available' : 'Linked'
  const position = page
    ? book.pageCount ? `Page ${Math.min(page, book.pageCount)} of ${book.pageCount}` : `Page ${page}`
    : undefined
  const progress = book.completedAt != null ? ['Finished', position].filter(Boolean).join(' · ')
    : position ?? (book.openedAt != null ? 'Opened' : 'Unread')

  async function open() {
    setOpening(true)
    try {
      await onSelect(async () => {
        const source = locate ? await reconnect(book.bookId) : await openBook(book.bookId)
        if (source && !source.handle) await getCover(book, new AbortController().signal, source.file)
        return source
      })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Choose Locate to select the original comic.')
    } finally {
      setOpening(false)
    }
  }

  return (
    <li className={styles.item}>
      <button id={id} ref={ref} className={styles.card} disabled={disabled || opening}
        aria-label={`${label} ${title}`} aria-describedby={description} title={book.name} onClick={() => void open()}>
        <motion.span className={styles.cover} layoutId={shared ? book.bookId : undefined}
          transition={{ type: 'spring', stiffness: 270, damping: 29 }}>
          {url ? reveal ? <motion.img src={url} alt="" initial={false}
            animate={hidden ? { opacity: 0, y: 12, scale: .96 } : { opacity: 1, y: 0, scale: 1 }}
            onLoad={() => setLoaded(true)}
            onViewportEnter={() => setEntered(true)}
            viewport={{ once: true }}
            transition={{ duration: .25, ease: 'easeOut' }}
          /> : <img src={url} alt="" /> : <span className={styles.placeholder}>
            <svg viewBox="0 0 48 48" width="42" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M5 7l19 4 19-4v31l-19 4-19-4zM24 11v31M10 14l9 2v10l-9-2zM29 16l9-2m-9 9 9-2m-9 9 9-2"/>
            </svg>
            {url === null ? 'Cover unavailable' : 'Loading cover…'}
          </span>}
        </motion.span>
        <strong>{title}</strong>
        <span className={styles.meta} id={description}>
          {[seriesOf(book), volumeOf(book) != null && '#' + volumeOf(book), progress, status].filter(Boolean).join(' · ')}
        </span>
        <span className={styles.action}>{opening ? 'Opening…' : label} →</span>
      </button>
      <button className={styles.star} aria-label={`Favorite ${title}`} aria-pressed={!!book.favorite}
        aria-disabled={saving || disabled || opening} onClick={() => {
          if (!saving && !disabled && !opening) onFavorite()
        }}>{book.favorite ? '★' : '☆'}</button>
      <button className={styles.edit} aria-label={`Edit ${title}`} disabled={disabled || saving || opening}
        onClick={onEdit}>Edit</button>
      {error && <p role="alert">{error}</p>}
    </li>
  )
}
