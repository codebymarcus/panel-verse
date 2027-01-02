import { expect, test } from 'vitest'
import { comicTitle, formatOf } from './formats'

test('recognizes a final comic extension regardless of case', () => {
  expect(formatOf('Case.CBZ')).toBe('cbz')
  expect(formatOf('Book.CbZ')).toBe('cbz')
  for (const name of ['old.cbr.tmp', 'Book.pdf.zip', 'Book.cbz.tmp', 'cbz', 'filecbz', '']) {
    expect(formatOf(name)).toBeUndefined()
    expect(comicTitle(name)).toBe(name)
  }
})

test('title preserves punctuation, casing and all but the final supported extension', () => {
  expect(comicTitle('Vol. 2 – 星.CBZ')).toBe('Vol. 2 – 星')
  expect(comicTitle('Book.cbz.cbz')).toBe('Book.cbz')
})
