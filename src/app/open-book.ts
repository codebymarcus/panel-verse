import { reopen, type Source } from '@/lib/files/source'
import { openDb } from '@/lib/storage/db'
import type { Book } from '@/lib/storage/catalog'

export async function openBook(bookId: string): Promise<Source> {
  const db = await openDb()
  let book: Book | undefined
  try {
    book = await new Promise<Book | undefined>((resolve, reject) => {
      const request = db.transaction('books').objectStore('books').get(bookId)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
  if (!book || (book.importedAt == null && book.openedAt == null)) throw Error('This comic is no longer in the library.')
  if (!book.handle || book.availability === 'missing') throw Error('Choose Locate to select the original comic.')
  const source = await reopen(book.handle)
  if (source.file.size !== book.size || source.file.lastModified !== book.lastModified) {
    throw Error('This file has changed. Sync its folder or choose Locate to confirm the file.')
  }
  return { ...source, linkedBookId: bookId }
}
