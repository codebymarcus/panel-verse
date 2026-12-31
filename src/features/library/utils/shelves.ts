type BookSummary = {
  bookId: string
  openedAt?: number
  completedAt?: number
  page?: number
}

export function buildShelves<T extends BookSummary>(books: T[]) {
  const recent = books.filter(book => book.openedAt != null)
    .sort((a, b) => b.openedAt! - a.openedAt!)
  const continuing = recent.filter(book => book.completedAt == null && !!book.page)
  return { continuing, recent }
}
