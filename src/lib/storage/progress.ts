import { openDb } from './db'

export type Position = { bookId: string; index: number; offset: number }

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
