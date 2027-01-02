import { formatOf } from '@/lib/pages/formats'
import type { Book } from '@/lib/storage/catalog'
import { driveCover } from '../api/drive-covers'
import { useCover } from '../hooks/use-cover'
import card from './LibraryPage.module.scss'
import styles from './DriveShelf.module.scss'

type Props = {
  book: Book & { item: string; path: string; page?: number }
  disabled: boolean
  changed: boolean
  onRead(): void
  onSave(): void
  onFavorite(): void
}

export function DriveCard({ book, disabled, changed, onRead, onSave, onFavorite }: Props) {
  const { ref, url } = useCover(book, driveCover)
  const state = book.completedAt != null ? 'Finished' : book.page ? 'Reading' : 'Unread'
  const format = formatOf(book.name)?.toUpperCase()
  return <li className={card.item} data-item={book.item}>
    <button className={card.card} ref={ref} disabled={disabled} aria-label={'Read Drive comic ' + book.title} onClick={onRead}>
      <span className={card.cover}>
        {url ? <img src={url} alt="" /> : <span className={card.placeholder}>
          <svg width="34" height="34" viewBox="0 0 32 32" fill="none" stroke="currentColor" aria-hidden="true">
            <path d="M3 5l13 4 13-4v19l-13 4-13-4zM16 9v19M7 11l5 2m-5 3 5 2m8-5 5-2m-5 7 5-2"/>
          </svg>{format}
        </span>}
      </span>
      <span className={card.badges}><span>{book.offline ? 'Offline' : 'Online only'}</span>
        <span data-progress={state}>{state}</span></span>
      <strong>{book.title}</strong>
      <span className={card.meta + ' ' + styles.metadata}>
        <small>{book.path}</small>
        {format} · {book.size < 1048576 ? Math.ceil(book.size / 1024) + ' KiB' : (book.size / 1048576).toFixed(1) + ' MiB'}
        {changed && <small>Different revision saved. Saving this one keeps both.</small>}
        {!!book.page && <small>Page {book.page}{book.pageCount ? ' of ' + book.pageCount : ''}</small>}
        {!!book.pageCount && <progress className={styles.progress} aria-label="Reading progress"
          max={book.pageCount} value={book.completedAt != null ? book.pageCount : book.page ?? 0} />}
      </span>
      <span className={card.action}>{state === 'Reading' ? 'Resume' : 'Read'} →</span>
    </button>
    <div className={styles.actions}>
      {!book.offline && <button disabled={disabled} onClick={onSave}>Save offline</button>}
      <button disabled={disabled} aria-label={'Favorite ' + book.title} aria-pressed={!!book.favorite}
        onClick={onFavorite}>{book.favorite ? '★' : '☆'}</button>
    </div>
  </li>
}
