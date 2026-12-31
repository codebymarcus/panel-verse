import { useMemo, useState } from 'react'
import type { Book } from '@/lib/storage/catalog'
import { emptyQuery, filterBooks } from '../utils/filter'

export function useLibrary(books: Book[], pages: Map<string, number>, rootId?: string) {
  const [query, setQuery] = useState(emptyQuery)
  const active = !!query.text.trim() || query.favorites || query.status !== 'all'
  const summaries = useMemo(() => books.map(book => ({
    ...book, title: book.title ?? book.name, page: pages.get(book.bookId),
  })), [books, pages])
  const matches = useMemo(() => active ? filterBooks(
    rootId ? summaries.filter(book => book.rootId === rootId) : summaries, query,
  ) : [], [active, summaries, rootId, query])
  return { query, setQuery, active, matches }
}
