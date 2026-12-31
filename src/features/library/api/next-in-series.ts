import { seriesOf, volumeOf } from '../utils/series'
import { libraryBooks } from './import'

export async function nextInSeries(bookId: string): Promise<string | null> {
  const result = await findNextComic(bookId)
  return typeof result === 'string' ? null : result.bookId
}

export async function findNextComic(bookId: string) {
  const books = await libraryBooks()
  const current = books.find(book => book.bookId === bookId)
  if (!current) return 'unknown' as const

  const series = seriesOf(current)
  const order = volumeOf(current)
  if (!series || order == null || !Number.isFinite(order)) return 'unknown' as const

  let nextOrder = Infinity
  let next: typeof current | undefined
  let incomplete = false
  for (const book of books) {
    if (book.bookId === bookId || seriesOf(book) !== series) continue
    const volume = volumeOf(book)
    if (volume == null || !Number.isFinite(volume)) {
      incomplete = true
      continue
    }
    if (volume < order) continue
    if (volume === order) return 'unknown' as const
    if (volume < nextOrder) {
      nextOrder = volume
      next = book
    } else if (volume === nextOrder) {
      next = undefined
    }
  }
  if (!next) return nextOrder === Infinity && !incomplete ? 'last' as const : 'unknown' as const
  return next
}
