import { comicTitle } from '@/lib/pages/formats'
import type { fileMetadata } from '../files/source'

export type Book = ReturnType<typeof fileMetadata> & {
  bookId: string
  createdAt: number
  importedAt?: number
  handle?: FileSystemFileHandle
  desktopId?: string
  edition?: string
  offline?: boolean
  rootId?: string
  relativePath?: string
  title?: string
  manualTitle?: string
  availability?: 'unknown' | 'available' | 'missing' | 'denied'
  pageCount?: number
  favorite?: boolean
  openedAt?: number
  completedAt?: number
  inferredSeries?: string
  manualSeries?: string
  inferredVolume?: number
  manualVolume?: number
}

// Phase 1 records have only file metadata, identity and creation time.
export function deleteBookRecords(db: IDBDatabase, bookId: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const bookmarks = IDBKeyRange.bound([bookId], [bookId, []])
    const stores = ['books', 'positions', 'covers', 'bookmarks', 'statistics']
    if (db.objectStoreNames.contains('downloads')) stores.push('downloads')
    const tx = db.transaction(stores, 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? new Error('Removal aborted'))
    try {
      if (stores.includes('downloads')) tx.objectStore('downloads').delete(bookId)
      tx.objectStore('books').delete(bookId)
      tx.objectStore('positions').delete(bookId)
      tx.objectStore('covers').delete(bookId)
      tx.objectStore('statistics').delete(bookId)
      tx.objectStore('bookmarks').delete(bookmarks)
    } catch (error) {
      tx.abort()
      reject(error)
    }
  })
}

export async function readBooks(db: IDBDatabase) {
  const books = await new Promise<Book[]>((resolve, reject) => {
    const request = db.transaction('books').objectStore('books').getAll()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return books.map(book => ({
    ...book,
    title: book.title ?? comicTitle(book.name),
    favorite: book.favorite ?? false,
    availability: book.availability ?? 'unknown',
  }))
}

export function recordDisplay(db: IDBDatabase, bookId: string, pageCount: number): Promise<void> {
  return updateBook(db, bookId, { openedAt: Date.now(), pageCount })
}

export type Overrides = Pick<Book, 'manualTitle' | 'manualSeries' | 'manualVolume'>

export function updateBook(db: IDBDatabase, bookId: string, changes: Overrides & Pick<Book, 'favorite' | 'openedAt' | 'pageCount'>): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('books', 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    const store = tx.objectStore('books')
    const request = store.get(bookId)
    request.onsuccess = () => {
      const book: Book | undefined = request.result
      if (book) store.put({ ...book, ...changes })
      else tx.abort()
    }
  })
}

export function writeBook(db: IDBDatabase, book: Book): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('books', 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    tx.objectStore('books').put(book)
  })
}
