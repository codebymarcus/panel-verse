import { openDb } from './db'

export type Statistics = {
  bookId: string
  activeMs: number
  pageIndexes: number[]
  completed: boolean
}

type Change = (row: Statistics) => boolean

// Read and update inside the caller's transaction so competing tabs cannot lose increments.
function modify(store: IDBObjectStore, bookId: string, change: Change) {
  const request = store.get(bookId)
  request.onsuccess = () => {
    // Older records contain only bookId and activeMs.
    const row: Statistics = { activeMs: 0, pageIndexes: [], completed: false, ...request.result, bookId }
    if (change(row)) store.put(row)
  }
}

async function update(bookId: string, change: Change, connection?: IDBDatabase): Promise<void> {
  // Use the live reader connection on pagehide so the transaction starts synchronously.
  const db = connection ?? await openDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['books', 'statistics'], 'readwrite')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('Statistics update aborted'))
      const book = tx.objectStore('books').getKey(bookId)
      book.onsuccess = () => {
        if (book.result !== undefined) modify(tx.objectStore('statistics'), bookId, change)
      }
    })
  } finally {
    if (!connection) db.close()
  }
}

export async function addReadingTime(bookId: string, milliseconds: number, connection?: IDBDatabase): Promise<void> {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) return
  await update(bookId, row => {
    row.activeMs += milliseconds
    return true
  }, connection)
}

export async function recordPages(bookId: string, indexes: number[], connection?: IDBDatabase): Promise<void> {
  const pages = indexes.filter(index => Number.isSafeInteger(index) && index >= 0)
  if (!pages.length) return
  await update(bookId, row => {
    const unique = new Set(row.pageIndexes)
    for (const index of pages) unique.add(index)
    if (unique.size === row.pageIndexes.length) return false
    row.pageIndexes = [...unique]
    return true
  }, connection)
}

function complete(row: Statistics) {
  if (row.completed) return false
  row.completed = true
  return true
}

export function recordFinish(bookId: string): Promise<void> {
  return update(bookId, complete)
}

// Finish has already verified the book exists. Commit the flag with its final position.
export function queueFinish(tx: IDBTransaction, bookId: string) {
  modify(tx.objectStore('statistics'), bookId, complete)
}
