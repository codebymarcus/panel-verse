import { useMemo, useState } from 'react'
import { updateBook, type Book } from '@/lib/storage/catalog'
import { openDb } from '@/lib/storage/db'
import { emptyQuery, filterBooks } from '../utils/filter'
import { buildShelves } from '../utils/shelves'

export async function setFavorite(bookId: string, value: boolean) {
  const db = await openDb()
  try { await updateBook(db, bookId, { favorite: value }) }
  finally { db.close() }
}

export function useFavorites(update: (id: string, favorite: boolean) => void) {
  const [pending, setPending] = useState<string>()
  const [error, setError] = useState('')
  async function toggle(book: Book) {
    if (pending) return
    setPending(book.bookId)
    setError('')
    update(book.bookId, !book.favorite)
    try {
      await setFavorite(book.bookId, !book.favorite)
    } catch {
      update(book.bookId, !!book.favorite)
      setError('Could not save this favorite. Please try again.')
    } finally {
      setPending(undefined)
    }
  }
  return { toggle, pending, error }
}

export function useLibrary(books: Book[], pages: Map<string, number>, rootId?: string, initialQuery = emptyQuery) {
  const [query, setQuery] = useState(initialQuery)
  const active = !!query.text.trim() || query.favorites || query.status !== 'all'
  const summaries = useMemo(() => books.map(book => ({
    ...book, title: book.title ?? book.name, page: pages.get(book.bookId),
  })), [books, pages])
  const matches = useMemo(() => active ? filterBooks(
    rootId ? summaries.filter(book => book.rootId === rootId) : summaries, query,
  ) : [], [active, summaries, rootId, query])
  const shelves = useMemo(() => buildShelves(summaries), [summaries])
  return { query, setQuery, active, matches, shelves }
}
