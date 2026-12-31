import { useId, useState, type ReactNode } from 'react'
import type { Book } from '@/lib/storage/catalog'
import styles from './LibraryPage.module.scss'

type Props = {
  title: string
  books: Book[]
  renderBook(book: Book): ReactNode
}

export function ReadingShelf({ title, books, renderBook }: Props) {
  const heading = useId()
  const [limit, setLimit] = useState(3)
  if (!books.length) return null
  return <section aria-labelledby={heading} className={styles.shelf}>
    <h2 id={heading}>{title} <small>{books.length}</small></h2>
    <ul className={styles.books} data-view="list">
      {books.slice(0, limit).map(renderBook)}
    </ul>
    {books.length > 3 && <button className={styles.secondary}
      aria-label={limit < books.length ? 'Show more in ' + title : 'Show fewer in ' + title}
      onClick={() => setLimit(limit < books.length ? limit + 12 : 3)}>
      {limit < books.length ? 'Show more' : 'Show fewer'}
    </button>}
  </section>
}
