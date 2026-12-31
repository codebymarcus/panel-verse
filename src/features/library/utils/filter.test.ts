import { expect, test } from 'vitest'
import { emptyQuery, filterBooks } from './filter'

const books = [
  { bookId: 'a', title: 'Issue 2', favorite: true, inferredSeries: 'Orbit' },
  { bookId: 'b', title: 'Issue 10', favorite: true, manualSeries: 'Orbit', page: 1, pageCount: 1 },
  { bookId: 'c', title: 'Orbit', page: 2 },
  { bookId: 'd', title: 'Issue 2', completedAt: 1, page: 8, inferredSeries: 'Orbit', manualSeries: 'Nova' },
]

test('intersects trimmed series or title with favorites and reading status', () => {
  const query = { text: '  oRBiT ', favorites: true, status: 'reading' as const }
  expect(filterBooks(books, query).map(b => b.bookId)).toEqual(['b'])
  expect(filterBooks(books, { ...query, favorites: false })).toEqual([books[1], books[2]])
  expect(filterBooks(books, { ...emptyQuery, status: 'finished' })).toEqual([books[3]])
  expect(filterBooks(books, { ...emptyQuery, status: 'unread' })).toEqual([books[0]])
  expect(filterBooks(books, { ...emptyQuery, text: 'orbit' })).not.toContain(books[3])
})

test('clearing filters restores stable natural title order', () => {
  expect(filterBooks(books, { ...emptyQuery, text: 'missing' })).toEqual([])
  expect(filterBooks(books, emptyQuery).map(b => b.bookId)).toEqual(['a', 'd', 'b', 'c'])
  expect(filterBooks(books, { ...emptyQuery, text: '  ' })).toEqual(filterBooks(books, emptyQuery))
})
