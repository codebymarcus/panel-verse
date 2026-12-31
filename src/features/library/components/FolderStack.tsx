import { motion, useReducedMotion } from 'framer-motion'
import type { Book } from '@/lib/storage/catalog'
import { useCover } from '../hooks/use-cover'
import styles from './LibraryPage.module.scss'

function Layer({ book, side }: { book: Book; side: number }) {
  const { ref, url } = useCover<HTMLSpanElement>(book)
  const reduced = useReducedMotion()
  const pose = (spread: number) => ({
    rotate: side * spread, x: side * spread * 2 + '%', y: side ? '4%' : '0%',
  })
  return <motion.span className={styles.layer} ref={ref}
    layoutId={reduced ? undefined : book.bookId}
    variants={{ closed: pose(9), open: pose(reduced ? 9 : 15) }}
    transition={{ type: 'spring', stiffness: 320, damping: 29 }}>
    {url ? <img src={url} alt="" /> : <span>{book.title ?? book.name}</span>}
  </motion.span>
}

export const previewCount = 3
type Props = { name: string; books: Book[]; onOpen(origin?: DOMRect): void; id: string }

export function FolderStack({ name, books, onOpen, id }: Props) {
  const count = books.length + (books.length === 1 ? ' comic' : ' comics')
  return <li>
    <motion.button id={id} className={styles.card} aria-label={`Open ${name} ${count}`}
      onClick={event => onOpen(event.currentTarget.querySelector('.' + styles.layer)?.getBoundingClientRect())}
      initial={false} animate="closed" whileHover="open" whileFocus="open">
      <span className={styles.stack} aria-hidden="true">
        {books.slice(0, previewCount).map((book, i) =>
          <Layer key={book.bookId} book={book} side={[0, -1, 1][i]} />)}
        {!books.length && <span>Empty folder</span>}
      </span>
      <strong>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M2 5a2 2 0 0 1 2-2h6l3 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/>
        </svg>
        {name}
      </strong>
      <span className={styles.action}>{count} →</span>
    </motion.button>
  </li>
}
