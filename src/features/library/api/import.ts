import { formatOf } from '@/lib/pages/formats'
import { pickFiles, type Source } from '@/lib/files/source'
import { localSource } from '@/lib/providers/local'
import { openDb, pruneDesktopLinks, resolveBookRecord } from '@/lib/storage/db'
import { deleteBookRecords, readBooks, type Book } from '@/lib/storage/catalog'
import type { ImportSummary } from '../types'
import { cancelCovers, getCover } from './covers'
import { listRoots } from './rescan'
import { inferSeries, orderBooks } from '../utils/series'

export async function removeBook(bookId: string): Promise<void> {
  async function remove() {
    const db = await openDb()
    try {
      cancelCovers(bookId)
      await deleteBookRecords(db, bookId)
      await pruneDesktopLinks(db)
    } finally { db.close() }
  }
  return navigator.locks ? navigator.locks.request('panel-verse:books', remove) : remove()
}

export async function clearImports() {
  async function clear() {
    const db = await openDb()
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['books', 'roots'], 'readwrite')
        tx.objectStore('roots').clear()
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
        const request = tx.objectStore('books').openCursor()
        request.onsuccess = () => {
          const cursor = request.result
          if (!cursor) return
          const book = cursor.value
          if (!book.offline && book.importedAt !== undefined) {
            delete book.importedAt
            delete book.rootId
            delete book.relativePath
            if (book.openedAt == null) delete book.desktopId
            cursor.update(book)
          }
          cursor.continue()
        }
      })
      await pruneDesktopLinks(db)
    } finally {
      db.close()
    }
  }
  return navigator.locks ? navigator.locks.request('panel-verse:books', clear) : clear()
}

export async function libraryBooks(onDrive?: (records: Book[]) => void): ReturnType<typeof readBooks> {
  const db = await openDb()
  try {
    const [books, roots] = await Promise.all([readBooks(db), listRoots()])
    onDrive?.(books.filter(book => book.edition && !book.offline))
    const names = new Map(roots.map(root => [root.rootId, root.name]))
    return orderBooks(books.filter(book => book.edition ? book.offline : book.importedAt != null || book.openedAt != null).map(book => {
      const root = book.rootId && names.get(book.rootId)
      const guess = inferSeries(root && book.relativePath ? root + '/' + book.relativePath : book.name)
      return { ...book, inferredSeries: guess.inferredSeries, inferredVolume: guess.inferredVolume,
        title: book.manualTitle ?? book.title }
    }))
  } finally {
    db.close()
  }
}

export async function importedBooks() {
  return (await libraryBooks()).filter(book => book.importedAt != null)
}

async function runImport(items: (Source | File | FileSystemFileHandle)[]): Promise<ImportSummary> {
  const result = { added: 0, existing: 0, failed: 0, cancelled: 0 }
  const seen = new Set<File>()
  for (const item of items) {
    try {
      const source = await localSource(item)
      if (!formatOf(source.file.name)) {
        result.failed++
        continue
      }
      if (!source.handle && seen.has(source.file)) {
        result.existing++
        continue
      }
      const { added, book } = await resolveBookRecord(source, { importing: true })
      if (!source.handle) {
        seen.add(source.file)
        // The input fallback cannot supply this file again after a reload.
        await getCover(book, new AbortController().signal, source.file)
      }
      if (added) result.added++
      else result.existing++
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') result.cancelled++
      else result.failed++
    }
  }
  return result
}

export function importFiles(sources: Source[]): Promise<ImportSummary> {
  return runImport(sources)
}

export async function selectImports(): Promise<ImportSummary> {
  const selected = await pickFiles(true)
  if (!selected.length) return { added: 0, existing: 0, failed: 0, cancelled: 1 }
  return runImport(selected)
}
