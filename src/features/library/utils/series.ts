import { comicTitle } from '@/lib/pages/formats'
import type { Book } from '@/lib/storage/catalog'

type SeriesGuess = Pick<Book, 'inferredSeries' | 'inferredVolume'>
type Metadata = SeriesGuess & Pick<Book, 'manualSeries' | 'manualVolume'>

export function inferSeries(path: string): SeriesGuess {
  const parts = path.split(/[\\/]/)
  const name = comicTitle(parts.pop()!).trim()
  const parent = parts.pop()?.trim()
  // A collection prefix can differ from the explicitly labelled issue number.
  const issue = /^(?:\d+\s+)?([^\d]+?)\s+issue\s*#\s*(\d+)$/i.exec(name)
  if (issue && issue[1].trim() && Number.isSafeInteger(Number(issue[2]))) {
    return { inferredSeries: issue[1].trim(), inferredVolume: Number(issue[2]) }
  }
  if (!parent || name.match(/\d+/g)?.length !== 1) return {}
  const tagged = /(?:^|[\s._-])(?:v(?:ol(?:ume)?)?|c(?:h(?:apter)?)?)\.?[\s_-]*#?(\d+)(?=$|[\s._-])/i.exec(name)
  const digits = tagged?.[1] ?? /(?:^|[\s_-])#?(\d+)$/.exec(name)?.[1]
  const volume = Number(digits)
  if (!Number.isSafeInteger(volume) || (!tagged && volume >= 1900 && volume <= 2099)) return {}
  return { inferredSeries: parent, inferredVolume: volume }
}

export const seriesOf = (book: Metadata) => book.manualSeries ?? book.inferredSeries
export const volumeOf = (book: Metadata) => book.manualVolume ?? book.inferredVolume

const natural = new Intl.Collator(undefined, { numeric: true })

export function orderBooks<T extends Metadata & { title: string }>(books: T[]): T[] {
  const key = (book: T) => volumeOf(book) == null ? book.title : seriesOf(book) ?? book.title
  return [...books].sort((a, b) => natural.compare(key(a), key(b))
    || (volumeOf(a) ?? Infinity) - (volumeOf(b) ?? Infinity)
    || natural.compare(a.title, b.title))
}
