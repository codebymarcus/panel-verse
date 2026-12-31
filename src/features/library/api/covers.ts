import { openArchive } from '@/lib/archive/archive'
import { canRead } from '@/lib/files/source'
import { reduceThumbnail } from '@/lib/images/thumbnail'
import type { Book } from '@/lib/storage/catalog'
import { openDb } from '@/lib/storage/db'

type Revision = Pick<Book, 'name' | 'size' | 'lastModified'>
type Cover = { bookId: string; revision: string; blob: Blob }

function revision(file: Revision) {
  return JSON.stringify([file.name, file.size, file.lastModified])
}

async function cached(bookId: string): Promise<Cover | undefined> {
  const db = await openDb()
  try {
    return await new Promise<Cover | undefined>((resolve, reject) => {
      const request = db.transaction('covers').objectStore('covers').get(bookId)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

async function save(cover: Cover) {
  const db = await openDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('covers', 'readwrite')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
      tx.objectStore('covers').put(cover)
    })
  } finally {
    db.close()
  }
}

export async function getCover(book: Book, signal: AbortSignal, selected?: File): Promise<Blob | null> {
  try {
    const saved = await cached(book.bookId)
    signal.throwIfAborted()
    if (saved?.revision === revision(selected ?? book)) return saved.blob
    if (!selected && book.availability === 'missing') return null
    let file = selected
    if (!file) {
      if (!book.handle || !await canRead(book.handle)) return null
      file = await book.handle.getFile()
    }
    signal.throwIfAborted()
    const archive = await openArchive(file, signal)
    try {
      const first = await archive.page(0)
      signal.throwIfAborted()
      const blob = await reduceThumbnail(first, signal, 320, 512)
      if (!blob || signal.aborted) return null
      await save({ bookId: book.bookId, revision: revision(file), blob }).catch(() => {})
      return blob
    } finally {
      archive.close()
    }
  } catch {
    // Missing access or invalid artwork should never prevent opening another book.
    return null
  }
}
