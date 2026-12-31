import { pickFiles, selectedSource, type Source } from '@/lib/files/source'
import { openDb, resolveBookRecord } from '@/lib/storage/db'
import { readBooks } from '@/lib/storage/catalog'
import type { ImportSummary } from '../types'
import { getCover } from './covers'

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
          if (book.importedAt !== undefined) {
            delete book.importedAt
            delete book.rootId
            delete book.relativePath
            cursor.update(book)
          }
          cursor.continue()
        }
      })
    } finally {
      db.close()
    }
  }
  return navigator.locks ? navigator.locks.request('panel-verse:books', clear) : clear()
}

export async function libraryBooks() {
  const db = await openDb()
  try {
    return (await readBooks(db)).filter(book => book.importedAt != null || book.openedAt != null)
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }))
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
      const source = 'file' in item ? item : await selectedSource(item)
      if (!/\.cbz$/i.test(source.file.name)) {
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
