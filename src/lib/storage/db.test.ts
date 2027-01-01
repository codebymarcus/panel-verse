import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openDb, resolveBook } from './db'
import { IDBDatabase as FakeDatabase, IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { loadPosition } from './progress'
import { readBooks } from './catalog'

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.spyOn(window, 'confirm').mockReturnValue(false)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function comic(folder?: string, lastModified = 123) {
  const file = new File(['comic'], 'Issue.cbz', { lastModified })
  if (!folder) return { file }
  // Only the path data survives the test database's structured clone.
  const handle = Object.defineProperty({ folder }, 'isSameEntry', {
    value: async (other: { folder: string }) => folder === other.folder,
  }) as unknown as FileSystemFileHandle
  return { file, handle }
}

async function seedV1() {
  const source = comic('handoff')
  const position = { bookId: 'a', index: 6, offset: .4 }
  // Freeze the original schema independently of the current database opener.
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('panel-verse', 1)
    request.onupgradeneeded = () => {
      const db = request.result
      db.createObjectStore('books', { keyPath: 'bookId' }).add({
        bookId: 'a', name: 'Issue.cbz', size: 5, lastModified: 123,
        createdAt: 1000, handle: source.handle,
      })
      db.createObjectStore('positions', { keyPath: 'bookId' }).add(position)
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}

function verifySchema(db: IDBDatabase) {
  expect(db.version).toBe(3)
  expect([...db.objectStoreNames]).toEqual(['bookmarks', 'books', 'covers', 'positions', 'roots', 'statistics'])
  const tx = db.transaction([...db.objectStoreNames])
  for (const name of ['books', 'positions', 'covers', 'statistics']) expect(tx.objectStore(name).keyPath).toBe('bookId')
  expect(tx.objectStore('roots').keyPath).toBe('rootId')
  expect(tx.objectStore('bookmarks').keyPath).toEqual(['bookId', 'index'])
  expect(tx.objectStore('bookmarks').index('bookId').keyPath).toBe('bookId')
  for (const key of ['openedAt', 'rootId']) expect(tx.objectStore('books').index(key).keyPath).toBe(key)
}

test('fresh catalog has all stores and closes on a later version change', async () => {
  const db = await openDb()
  verifySchema(db)
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('panel-verse', 4)
    request.onblocked = () => reject(new Error('Stale connection'))
    request.onerror = () => reject(request.error)
    request.onsuccess = () => { request.result.close(); resolve() }
  })
})

test.each([seedV1, seedV2])('blocked upgrade from %s explains how to retry without changing history', async seed => {
  const stale = await seed()
  try {
    await expect(openDb()).rejects.toThrow(/close.*tabs/i)
  } finally {
    stale.close()
  }
  expect(await loadPosition('a')).toMatchObject({ index: 6, offset: .4 })
})

test('an interrupted upgrade rolls back and can be retried', async () => {
  const original = await seedV1()
  original.close()
  const createIndex = IDBObjectStore.prototype.createIndex
  vi.spyOn(IDBObjectStore.prototype, 'createIndex').mockImplementationOnce(function (this: IDBObjectStore, ...args) {
    const index = createIndex.apply(this, args)
    this.transaction.abort()
    return index
  })
  await expect(openDb()).rejects.toMatchObject({ name: 'AbortError' })
  expect(await indexedDB.databases()).toMatchObject([{ version: 1 }])
  const db = await openDb()
  verifySchema(db)
  expect(await readBooks(db)).toMatchObject([{ bookId: 'a', favorite: false, title: 'Issue', availability: 'unknown' }])
  db.close()
  expect(await loadPosition('a')).toMatchObject({ index: 6, offset: .4 })
})

test('reopening a Phase 1 database preserves the book handle, ID and fractional progress', async () => {
  const source = comic('handoff')
  const position = { bookId: 'a', index: 6, offset: .4 }
  const original = await seedV1()
  original.close()
  const db = await openDb()
  verifySchema(db)
  db.close()
  expect(await loadPosition('a')).toEqual(position)
  expect(await resolveBook(source)).toBe('a')
  expect(window.confirm).not.toHaveBeenCalled()
  expect(await loadPosition('a')).toEqual(position)
})

test('separate folders keep distinct IDs even with identical names, sizes and dates', async () => {
  const a = await resolveBook(comic('A'))
  const b = await resolveBook(comic('B'))
  expect(a).not.toBe(b)
  expect(await resolveBook(comic('A', 456))).toBe(a)
  expect(await resolveBook(comic('B'))).toBe(b)
  expect(window.confirm).not.toHaveBeenCalled()
})

test('metadata alone requires confirmation and declining creates a separate record', async () => {
  const id = await resolveBook(comic())
  vi.mocked(window.confirm).mockReturnValueOnce(true)
  expect(await resolveBook(comic('A'))).toBe(id)
  expect(await resolveBook(comic())).not.toBe(id)
  expect(await resolveBook(comic(undefined, 456))).not.toBe(id)
  expect(window.confirm).toHaveBeenCalledTimes(2)
})

test('access failure preserves the original record', async () => {
  const id = await resolveBook(comic('A'))
  const handle = { async isSameEntry() { throw new DOMException('Denied', 'NotAllowedError') } }
  await expect(resolveBook({ file: comic().file, handle: handle as unknown as FileSystemFileHandle }))
    .rejects.toMatchObject({ name: 'NotAllowedError' })
  expect(await resolveBook(comic('A'))).toBe(id)
})

async function seedV2() {
  const original = await seedV1()
  original.close()
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('panel-verse', 2)
    request.onupgradeneeded = () => {
      const db = request.result
      const books = request.transaction!.objectStore('books')
      books.createIndex('openedAt', 'openedAt')
      books.createIndex('rootId', 'rootId')
      db.createObjectStore('roots', { keyPath: 'rootId' })
      db.createObjectStore('covers', { keyPath: 'bookId' })
      const marks = db.createObjectStore('bookmarks', { keyPath: ['bookId', 'index'] })
      marks.createIndex('bookId', 'bookId')
      marks.add({ bookId: 'a', index: 6 })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

test('v2 upgrade rolls back on interruption and preserves bookmarks on retry', async () => {
  const old = await seedV2()
  old.close()
  const create = FakeDatabase.prototype.createObjectStore
  vi.spyOn(FakeDatabase.prototype, 'createObjectStore').mockImplementationOnce(function (this: IDBDatabase, ...args) {
    const store = create.apply(this, args)
    store.transaction.abort()
    return store
  })
  await expect(openDb()).rejects.toMatchObject({ name: 'AbortError' })
  expect(await indexedDB.databases()).toMatchObject([{ version: 2 }])
  const db = await openDb()
  verifySchema(db)
  const mark = db.transaction('bookmarks').objectStore('bookmarks').get(['a', 6])
  await new Promise(resolve => { mark.onsuccess = resolve })
  expect(mark.result).toEqual({ bookId: 'a', index: 6 })
  db.close()
  expect(await loadPosition('a')).toMatchObject({ index: 6 })
})
