import { fileMetadata, type Source } from '../files/source'

type Book = ReturnType<typeof fileMetadata> & {
  bookId: string
  createdAt: number
  handle?: FileSystemFileHandle
}

export function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('panel-verse', 1)
    request.onupgradeneeded = () => {
      for (const table of ['books', 'positions']) {
        request.result.createObjectStore(table, { keyPath: 'bookId' })
      }
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

function readBooks(db: IDBDatabase): Promise<Book[]> {
  return new Promise((resolve, reject) => {
    const request = db.transaction('books').objectStore('books').getAll()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function writeBook(db: IDBDatabase, book: Book): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('books', 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    tx.objectStore('books').put(book)
  })
}

async function matchBook(books: Book[], source: Source, signal?: AbortSignal) {
  const { handle, file } = source
  const candidates: Book[] = []
  let failure: unknown
  for (const book of books) {
    signal?.throwIfAborted()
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

export async function resolveBook(source: Source, signal?: AbortSignal): Promise<string> {
  async function resolve() {
    signal?.throwIfAborted()
    const db = await openDatabase()
    try {
      // Handle comparisons must run outside an IndexedDB transaction.
      const previous = await matchBook(await readBooks(db), source, signal)
      signal?.throwIfAborted()
      const book = {
        ...previous,
        ...fileMetadata(source.file),
        bookId: previous?.bookId ?? crypto.randomUUID(),
        createdAt: previous?.createdAt ?? Date.now(),
        handle: source.handle ?? previous?.handle,
      }
      await writeBook(db, book)
      return book.bookId
    } finally {
      db.close()
    }
  }
  // Serialize the lookup and insert across reader tabs.
  return navigator.locks ? navigator.locks.request('panel-verse:books', { signal }, resolve) : resolve()
}
