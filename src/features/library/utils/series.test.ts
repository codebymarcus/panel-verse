import { expect, test } from 'vitest'
import { inferSeries, orderBooks } from './series'

test('uses the nearest parent and orders numbered books independently of title', () => {
  const books = ['Vol. 010', 'Chapter 02', '001'].map((name, i) => ({
    title: String(i), ...inferSeries('Library/Orbit/' + name + '.cbz'),
  }))
  expect(books[0]).toMatchObject({ inferredSeries: 'Orbit', inferredVolume: 10 })
  expect(orderBooks(books).map(book => book.inferredVolume)).toEqual([1, 2, 10])
  const corrected = { ...books[2], manualVolume: 7 }
  expect(orderBooks([books[0], corrected, books[1]])).toEqual([books[1], corrected, books[0]])
})

test.each(['Orbit 2 2025', 'Vol 1 Ch 3', 'Special', '2025', '1080p'])('skips %s', name => {
  expect(inferSeries('Orbit/' + name + '.cbz')).toEqual({})
  expect(inferSeries('Vol 1.cbz')).toEqual({})
})
