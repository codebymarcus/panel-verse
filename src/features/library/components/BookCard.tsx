import { formatOf } from '@/lib/pages/formats'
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
  const locate = !book.offline && (missing || (!book.handle && !book.desktopId) || !!error)
  const title = book.title ?? book.name
  const label = locate ? 'Locate' : 'Read'
  const access = book.offline ? 'Offline' : missing ? 'Missing' : locate || book.availability === 'denied' ? 'Needs access' : ''
  const position = page
    ? book.pageCount ? `Page ${Math.min(page, book.pageCount)} of ${book.pageCount}` : `Page ${page}`
    : undefined
  const progress = book.completedAt != null ? 'Finished' : page ? 'Reading' : 'Unread'
  const series = [seriesOf(book), volumeOf(book) != null && '#' + volumeOf(book)].filter(Boolean).join(' · ')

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
    <li className={styles.item} data-missing={missing}>
      <button id={id} ref={ref} className={styles.card} disabled={disabled || opening}
        aria-label={`${label} ${title}`} aria-describedby={description + " " + description + "-meta"} title={book.name} onClick={() => void open()}>
        <motion.span className={styles.cover} layoutId={shared ? book.bookId : undefined}
          transition={{ duration: .26, ease: [.22, .8, .25, 1] }}>
          {url ? reveal ? <motion.img src={url} alt="" initial={false}
            animate={hidden ? { opacity: 0, y: 12, scale: .96 } : { opacity: 1, y: 0, scale: 1 }}
            onLoad={() => setLoaded(true)}
            onViewportEnter={() => setEntered(true)}
            viewport={{ once: true }}
            transition={{ duration: .16, ease: 'easeOut' }}
          /> : <img src={url} alt="" /> : <span className={styles.placeholder}>
            <svg viewBox="0 0 48 48" width="42" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M5 7l19 4 19-4v31l-19 4-19-4zM24 11v31M10 14l9 2v10l-9-2zM29 16l9-2m-9 9 9-2m-9 9 9-2"/>
            </svg>
            {url === null ? 'Cover unavailable' : 'Loading cover…'}
          </span>}
        </motion.span>
        <span className={styles.badges} id={description}>
          {access && <span className={styles.warning}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <circle cx="8" cy="8" r="6.5"/><path d="M8 4v5m0 1.5V12"/>
            </svg>{access}
          </span>}
          <span data-progress={progress}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              {progress === 'Finished' ? <path d="m2 8 4 4 8-8"/> : <>
                <circle cx="8" cy="8" r="6"/>
                {page && <path d="M8 2a6 6 0 0 1 0 12Z" fill="currentColor"/>}
              </>}
            </svg>{progress}
          </span>
        </span>
        <strong>{title}</strong>
        <span className={styles.meta} id={description + '-meta'}>
          {[formatOf(book.name)?.toUpperCase(), book.offline && 'Revision ' + book.edition?.split(':').slice(3).join(':'), series, position].filter(Boolean).join(' · ')}
        </span>
        <span className={styles.action}>{opening ? 'Opening…' : label} →</span>
      </button>
      <div className={styles.tools}>
        <button aria-label={`Edit ${title}`} disabled={disabled || saving || opening} onClick={onEdit}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16 17 3a2 2 0 0 1 3 3L7 19l-4 1zM14 6l4 4"/></svg>
          Edit
        </button>
        <button aria-label={`Favorite ${title}`} aria-pressed={!!book.favorite}
          title={book.favorite ? 'Remove from favorites' : 'Add to favorites'}
          aria-disabled={saving || disabled || opening} onClick={() => {
            if (!saving && !disabled && !opening) onFavorite()
          }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3 6.5 7 1-5 5 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5-5 7-1z"/></svg>
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </li>
  )
}
