import { orderBooks } from './series'

type BookSummary = {
  title: string
  bookId: string
  manualSeries?: string
  inferredSeries?: string
  favorite?: boolean
  completedAt?: number
  page?: number
}

export type LibraryQuery = {
  text: string
  favorites: boolean
  status: 'all' | 'unread' | 'reading' | 'finished'
}

export const emptyQuery: LibraryQuery = { text: '', favorites: false, status: 'all' }

export function filterBooks<T extends BookSummary>(books: T[], query: LibraryQuery): T[] {
  const term = query.text.trim().toLowerCase()
  return orderBooks(books.filter(book => {
    if (query.favorites && !book.favorite) return false
    const status = book.completedAt != null ? 'finished' : book.page ? 'reading' : 'unread'
    if (query.status !== 'all' && query.status !== status) return false
    const series = book.manualSeries ?? book.inferredSeries ?? ''
    return !term || book.title.toLowerCase().includes(term) || series.toLowerCase().includes(term)
  }))
}
