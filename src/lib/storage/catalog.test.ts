// @vitest-environment node
import { IDBFactory, IDBKeyRange, IDBObjectStore } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { removeBook } from '@/features/library/api/import'
import { openDb, resolveBookRecord } from './db'

const stores = ['books', 'positions', 'covers', 'bookmarks']
const original = new File(['original bytes'], 'issue.cbz')
let db: IDBDatabase
let id: string
beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.stubGlobal('IDBKeyRange', IDBKeyRange)
  db = await openDb()
  id = (await resolveBookRecord({ file: original }, { importing: true })).bookId
  const tx = db.transaction(stores, 'readwrite')
  tx.objectStore('books').put({ bookId: id + 'b', name: 'other.cbz' })
  for (const bookId of [id, id + 'b']) {
    for (const store of stores.slice(1)) tx.objectStore(store).put({ bookId, index: 0 })
    tx.objectStore('bookmarks').put({ bookId, index: 4 })
  }
})
afterEach(() => {
  db.close()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function records(id: string) {
  const tx = db.transaction(stores)
  return Promise.all(stores.map(store => new Promise<number>((resolve, reject) => {
    const table = tx.objectStore(store)
    const request = store === 'bookmarks' ? table.index('bookId').count(id) : table.count(id)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })))
}

test('removes only one comic and preserves the original bytes', async () => {
  const before = await original.arrayBuffer()
  await removeBook(id)
  expect(await records(id)).toEqual([0, 0, 0, 0])
  expect(await records(id + 'b')).toEqual([1, 1, 1, 2])
  expect(await original.arrayBuffer()).toEqual(before)
})

test('a failed bookmark deletion rolls back the whole removal', async () => {
  const del = IDBObjectStore.prototype.delete
  vi.spyOn(IDBObjectStore.prototype, 'delete').mockImplementation(function (this: IDBObjectStore, key) {
    const request = del.call(this, key)
    if (this.name === 'bookmarks') this.transaction.abort()
    return request
  })
  await expect(removeBook(id)).rejects.toBeDefined()
  expect(await records(id)).toEqual([1, 1, 1, 2])
})
