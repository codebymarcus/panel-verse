import { nextInSeries } from '@/features/library'
import { openBook } from './open-book'

export async function advancePastEnd(bookId: string) {
  const next = await nextInSeries(bookId)
  return next ? openBook(next, { automatic: true }) : null
}
