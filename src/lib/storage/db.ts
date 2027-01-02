import { desktop } from '../platform'
import { comicTitle } from '@/lib/pages/formats'
import { fileMetadata, type Source } from '../files/source'
import { readBooks, writeBook, type Book } from './catalog'

export function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('panel-verse', desktop ? 4 : 3)
    let blocked = false
    request.onblocked = () => {
      blocked = true
      reject(new DOMException('Close other Comic Reader tabs and reopen this comic to upgrade the library.', 'BlockedError'))
    }
    request.onupgradeneeded = event => {
      // A blocked open cannot be cancelled until its upgrade transaction starts.
      if (blocked) return request.transaction!.abort()
      const db = request.result
      if (event.oldVersion < 1) {
        db.createObjectStore('books', { keyPath: 'bookId' })
        db.createObjectStore('positions', { keyPath: 'bookId' })
      }
      if (event.oldVersion < 2) {
        const books = request.transaction!.objectStore('books')
        books.createIndex('openedAt', 'openedAt')
        books.createIndex('rootId', 'rootId')
        db.createObjectStore('roots', { keyPath: 'rootId' })
        db.createObjectStore('covers', { keyPath: 'bookId' })
        const bookmarks = db.createObjectStore('bookmarks', { keyPath: ['bookId', 'index'] })
        bookmarks.createIndex('bookId', 'bookId')
      }
      if (desktop && event.oldVersion < 4) db.createObjectStore('downloads')
      if (event.oldVersion < 3) db.createObjectStore('statistics', { keyPath: 'bookId' })
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      if (blocked) return db.close()
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

export type CatalogSource = Omit<Source, 'file'> & { file: ReturnType<typeof fileMetadata> }

export async function pruneDesktopLinks(db: IDBDatabase) {
  const bridge = globalThis.window?.desktopComics
  if (!bridge) return
  const ids = await new Promise<string[]>((resolve, reject) => {
    const tx = db.transaction(['books', 'roots'])
    const books = tx.objectStore('books').getAll()
    const roots = tx.objectStore('roots').getAll()
    tx.onabort = () => reject(tx.error)
    tx.oncomplete = () => resolve([
      ...books.result.map(book => book.desktopId),
      ...roots.result.map(root => root.handle.desktopFolder),
    ].filter(Boolean))
  })
  await bridge.retain(ids)
}

async function matchBook(books: Book[], source: CatalogSource, signal?: AbortSignal) {
  const { handle, file } = source
  if (source.edition) return books.find(book => book.edition === source.edition)
  if (source.linkedBookId) {
    const linked = books.find(book => book.bookId === source.linkedBookId)
    if (!linked) throw new Error('The library entry no longer exists.')
    return linked
  }
  const candidates: Book[] = []
  let failure: unknown
  for (const book of books) {
    signal?.throwIfAborted()
    if (book.edition) continue
    if (source.desktopId && book.desktopId) {
      if (source.desktopId === book.desktopId) return book
      continue
    }
    if (handle && book.handle) {
      try {
        if (await handle.isSameEntry(book.handle)) return book
      } catch (error) {
        // A different saved handle may still be an exact match.
        failure = error
      }
      continue
    }
    if (file.name === book.name && file.size === book.size && file.lastModified === book.lastModified) {
      candidates.push(book)
    }
  }
  if (failure) throw failure
  signal?.throwIfAborted()
  return candidates.find(book => window.confirm([
    'Is “' + file.name + '” the comic you added on ' + new Date(book.createdAt).toLocaleString() + '?',
    'The name, size and modification date match, but the file location could not be verified.',
    'Choose OK to reuse this record or Cancel to skip this match.',
  ].join('\n\n')))
}

export async function offlineFile(bookId: string): Promise<File> {
  const db = await openDb()
  try {
    return await new Promise<File>((resolve, reject) => {
      const request = db.transaction('downloads').objectStore('downloads').get(bookId)
      request.onsuccess = () => request.result instanceof File ? resolve(request.result) : reject(Error('Download unavailable.'))
      request.onerror = () => reject(request.error)
    })
  } finally { db.close() }
}

export async function resolveBook(source: Source, signal?: AbortSignal): Promise<string> {
  return (await resolveBookRecord(source, { signal })).bookId
}

export async function resolveBookRecord(source: CatalogSource, { signal, importing = false, location }: {
  signal?: AbortSignal
  importing?: boolean
  location?: { rootId: string; relativePath: string }
} = {}) {
  async function resolve() {
    signal?.throwIfAborted()
    const db = await openDb()
    try {
      // Handle comparisons must run outside an IndexedDB transaction.
      const books = await readBooks(db)
      // Other paths under this same directory cannot be this entry.
      const candidates = location ? books.filter(book =>
        book.rootId !== location.rootId || book.relativePath === location.relativePath) : books
      const previous = await matchBook(candidates, source, signal)
      signal?.throwIfAborted()
      const book = {
        ...previous,
        ...location,
        ...fileMetadata(source.file),
        ...(source.edition && { edition: source.edition, name: previous?.offline ? previous.name : '', title: previous?.offline ? previous.title : undefined }),
        availability: 'available' as const,
        bookId: previous?.bookId ?? source.edition ?? crypto.randomUUID(),
        createdAt: previous?.createdAt ?? Date.now(),
        importedAt: previous?.importedAt ?? (importing ? Date.now() : undefined),
        handle: source.handle ?? previous?.handle,
        desktopId: source.desktopId ?? previous?.desktopId,
      }
      if (source.relocated) {
        delete book.rootId
        delete book.relativePath
        delete book.pageCount
        book.handle = source.handle
        book.desktopId = source.desktopId
        if (previous && previous.title === comicTitle(previous.name)) delete book.title
      }
      await writeBook(db, book)
      if (source.relocated && previous?.desktopId) await pruneDesktopLinks(db)
      return { bookId: book.bookId, book, added: previous?.importedAt === undefined }
    } finally {
      db.close()
    }
  }
  // Serialize the lookup and insert across reader tabs.
  return navigator.locks ? navigator.locks.request('panel-verse:books', { signal }, resolve) : resolve()
}
