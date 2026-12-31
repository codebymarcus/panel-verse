import { canRead, reopen, selectedSource, type Source } from '@/lib/files/source'
import { openDb } from '@/lib/storage/db'
import type { Book } from '@/lib/storage/catalog'

async function lookup(bookId: string) {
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
  return book
}

export async function resumeBook(bookId: string): Promise<Source | null> {
  const book = await lookup(bookId)
  if (!book || book.openedAt == null || book.completedAt != null) return null
  return readSource(book, { automatic: true })
}

type Automatic = { automatic: true; file?: File }

export async function openBook(bookId: string, reload?: Automatic): Promise<Source> {
  const book = await lookup(bookId)
  if (!book || (book.importedAt == null && book.openedAt == null)) throw Error('This comic is no longer in the library.')
  return readSource(book, reload)
}

async function readSource(book: Book, reload?: Automatic): Promise<Source> {
  let source: Source
  if (reload?.file instanceof File && reload.file.name === book.name) {
    source = await selectedSource(reload.file)
  } else {
    if (!book.handle || book.availability === 'missing') throw Error('Choose Locate to select the original comic.')
    if (reload && !await canRead(book.handle)) throw Error('Read access is unavailable.')
    source = reload ? await selectedSource(book.handle) : await reopen(book.handle)
  }
  if (source.file.size !== book.size || source.file.lastModified !== book.lastModified) {
    throw Error('This file has changed. Sync its folder or choose Locate to confirm the file.')
  }
  return { ...source, linkedBookId: book.bookId }
}
