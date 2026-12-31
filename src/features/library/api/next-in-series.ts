import { seriesOf, volumeOf } from '../utils/series'
import { libraryBooks } from './import'

export async function nextInSeries(bookId: string): Promise<string | null> {
  const books = await libraryBooks()
  const current = books.find(book => book.bookId === bookId)
  if (!current) return null

  const series = seriesOf(current)
  const order = volumeOf(current)
  if (!series || order == null || !Number.isFinite(order)) return null

  let nextOrder = Infinity
  let nextId: string | null = null
  for (const book of books) {
    if (book.bookId === bookId || seriesOf(book) !== series) continue
    const volume = volumeOf(book)
    if (volume == null || !Number.isFinite(volume) || volume < order) continue
    if (volume === order) return null
    if (volume < nextOrder) {
      nextOrder = volume
      nextId = book.bookId
    } else if (volume === nextOrder) {
      nextId = null
    }
  }
  return nextId
}
