import { comicTitle } from '@/lib/pages/formats'
import { queueFinish } from './statistics'
import { openDb } from './db'
import type { Book } from './catalog'

export type Position = { bookId: string; index: number; offset: number }

function writeReadingState(db: IDBDatabase, position: Position, completedAt?: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const stores = ['positions', 'books']
    if (completedAt !== undefined) stores.push('statistics')
    const tx = db.transaction(stores, 'readwrite')
    const books = tx.objectStore('books')
    const request = books.get(position.bookId)
    let title: string
    tx.onabort = () => reject(tx.error)
    tx.oncomplete = () => resolve(title)
    request.onsuccess = () => {
      const book: Book | undefined = request.result
      if (!book) return tx.abort()
      title = book.manualTitle ?? book.title ?? comicTitle(book.name)
      books.put({ ...book, completedAt })
      tx.objectStore('positions').put(position)
      if (completedAt !== undefined) queueFinish(tx, position.bookId)
    }
  })
}

export function finishBook(db: IDBDatabase, bookId: string, lastIndex: number) {
  return writeReadingState(db, { bookId, index: lastIndex, offset: 1 }, Date.now())
}

export function restartBook(db: IDBDatabase, bookId: string) {
  return writeReadingState(db, { bookId, index: 0, offset: 0 })
}

export async function libraryPages() {
  const db = await openDb()
  try {
    const rows = await new Promise<Position[]>((resolve, reject) => {
      const request = db.transaction('positions').objectStore('positions').getAll()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    return new Map(rows.filter(row => Number.isSafeInteger(row.index) && row.index >= 0)
      .map(row => [row.bookId, row.index + 1]))
  } finally {
    db.close()
  }
}

export async function savePosition(position: Position, connection?: IDBDatabase): Promise<void> {
  const db = connection ?? await openDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('positions', 'readwrite')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
      tx.objectStore('positions').put(position)
    })
  } finally {
    if (!connection) db.close()
  }
}

export async function loadPosition(bookId: string, connection?: IDBDatabase): Promise<Position | null> {
  const db = connection ?? await openDb()
  try {
    const saved = await new Promise<Position | undefined>((resolve, reject) => {
      const request = db.transaction('positions').objectStore('positions').get(bookId)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    if (!saved || !Number.isSafeInteger(saved.index) || saved.index < 0 ||
        !Number.isFinite(saved.offset) || saved.offset < 0 || saved.offset > 1) return null
    return saved
  } finally {
    if (!connection) db.close()
  }
}
