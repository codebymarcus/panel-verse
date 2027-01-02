// @vitest-environment node
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openDb } from './db'
import { finishBook, restartBook } from './progress'
import { addReadingTime, readTotals, recordFinish, recordPages, type Statistics } from './statistics'

let db: IDBDatabase
beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  db = await openDb()
  const books = db.transaction('books', 'readwrite').objectStore('books')
  for (const bookId of ['a', 'b']) books.put({ bookId, name: bookId + '.cbz' })
})
afterEach(() => {
  db.close()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function stats(id = 'a') {
  return new Promise<Statistics | undefined>((resolve, reject) => {
    const request = db.transaction('statistics').objectStore('statistics').get(id)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

test('unique page indexes survive retries, overlapping writes and reopening', async () => {
  await addReadingTime('a', 500)
  await Promise.all([recordPages('a', [0, 1]), recordPages('a', [1, 2]), addReadingTime('a', 125)])
  await recordPages('a', [0, 1, 1, 2, -1, 0.5, NaN, Infinity])
  await recordPages('b', [0])
  db.close()
  db = await openDb()
  const row = await stats()
  expect(row?.pageIndexes).toHaveLength(3)
  expect(new Set(row?.pageIndexes)).toEqual(new Set([0, 1, 2]))
  expect(row?.activeMs).toBe(625)
  expect((await stats('b'))?.pageIndexes).toEqual([0])
  expect(row?.completed).toBe(false)
})

test('a finish is counted once across rereading, retries and further time updates', async () => {
  await recordPages('a', [0])
  await finishBook(db, 'a', 0)
  expect((await stats())?.completed).toBe(true)
  await restartBook(db, 'a')
  expect((await stats())?.completed).toBe(true)
  await Promise.all([recordFinish('a'), recordFinish('a'), finishBook(db, 'a', 0)])
  await addReadingTime('a', 250)
  expect(await stats()).toEqual({ bookId: 'a', activeMs: 250, pageIndexes: [0], completed: true })
})

test('failed completion leaves statistics unchanged', async () => {
  await recordPages('a', [0])
  const put = IDBObjectStore.prototype.put
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
    const request = put.apply(this, args)
    if (this.name === 'statistics') this.transaction.abort()
    return request
  })
  await expect(finishBook(db, 'a', 0)).rejects.toBeDefined()
  expect((await stats())?.completed).toBe(false)
})

test('late updates never create statistics for a removed book', async () => {
  db.transaction('books', 'readwrite').objectStore('books').delete('a')
  await recordPages('a', [0])
  await recordFinish('a')
  expect(await stats()).toBeUndefined()
})

test('totals include time-only records and count each book independently', async () => {
  expect(await readTotals()).toEqual({ activeMs: 0, pages: 0, books: 0 })
  db.transaction('statistics', 'readwrite').objectStore('statistics').put({ bookId: 'b', activeMs: 500 })
  await addReadingTime('a', 1000)
  await recordPages('a', [0, 1, 0, 2])
  await recordFinish('a')
  await recordFinish('a')
  expect(await readTotals()).toEqual({ activeMs: 1500, pages: 3, books: 1 })
  await recordPages('b', [0])
  expect(await readTotals()).toEqual({ activeMs: 1500, pages: 4, books: 1 })
})
