import { openDb } from './db'

export async function listBookmarks(bookId: string): Promise<number[]> {
  const db = await openDb()
  try {
    return await new Promise<number[]>((resolve, reject) => {
      // Equal index keys are ordered by the compound primary key [bookId, index].
      const request = db.transaction('bookmarks').objectStore('bookmarks').index('bookId').getAll(bookId)
      request.onsuccess = () => resolve(request.result.map(row => row.index))
      request.onerror = () => reject(request.error)
    })
  } finally { db.close() }
}

export async function toggleBookmark(bookId: string, index: number): Promise<boolean> {
  if (!Number.isSafeInteger(index) || index < 0) throw new RangeError('Invalid page')
  const db = await openDb()
  try {
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction('bookmarks', 'readwrite')
      const store = tx.objectStore('bookmarks')
      const key = [bookId, index]
      const lookup = store.getKey(key)
      let added = false
      lookup.onsuccess = () => {
        added = lookup.result === undefined
        if (added) store.add({ bookId, index })
        else store.delete(key)
      }
      tx.oncomplete = () => resolve(added)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}
