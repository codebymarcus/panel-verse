import { expect, test } from 'vitest'
import { buildShelves } from './shelves'

test('only unfinished reads with positions continue, all successful opens appear in recent order', () => {
  const books = [
    { bookId: 'partial', openedAt: 10, page: 4 },
    { bookId: 'untouched' },
    { bookId: 'finished', openedAt: 20, completedAt: 15, page: 1 },
  ]
  const { continuing, recent } = buildShelves(books)
  expect(continuing.map(b => b.bookId)).toEqual(['partial'])
  expect(recent.map(b => b.bookId)).toEqual(['finished', 'partial'])
})

test('one-page and unknown-length reads stay unfinished until explicitly completed', () => {
  const books = [
    { bookId: 'unknown', openedAt: 1, page: 6 },
    { bookId: 'single', openedAt: 3, page: 1, pageCount: 1 },
    { bookId: 'no-position', openedAt: 2 },
  ]
  const { continuing, recent } = buildShelves(books)
  expect(continuing).toEqual([books[1], books[0]])
  expect(recent).toEqual([books[1], books[2], books[0]])
})
