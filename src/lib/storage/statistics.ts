import { openDb } from './db'

export type Statistics = { bookId: string; activeMs: number }

export async function addReadingTime(bookId: string, milliseconds: number, connection?: IDBDatabase): Promise<void> {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) return
  // Use the live reader connection on pagehide so the transaction starts synchronously.
  const db = connection ?? await openDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['books', 'statistics'], 'readwrite')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('Statistics update aborted'))
      const book = tx.objectStore('books').getKey(bookId)
      book.onsuccess = () => {
        if (book.result === undefined) return
        const stats = tx.objectStore('statistics')
        const request = stats.get(bookId)
        request.onsuccess = () => {
          const previous: Statistics | undefined = request.result
          stats.put({ ...previous, bookId, activeMs: (previous?.activeMs ?? 0) + milliseconds })
        }
      }
    })
  } finally {
    if (!connection) db.close()
  }
}
