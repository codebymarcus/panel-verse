import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openDb } from '@/lib/storage/db'
import { writeBook, type Book } from '@/lib/storage/catalog'
import { findNextComic, nextInSeries } from './next-in-series'

let db: IDBDatabase
beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  db = await openDb()
  const roots = db.transaction('roots', 'readwrite').objectStore('roots')
  roots.put({ rootId: 'root', name: 'Library' })
})
afterEach(() => {
  db.close()
  vi.unstubAllGlobals()
})

function add(bookId: string, path: string, overrides: Partial<Book> = {}) {
  return writeBook(db, {
    bookId, name: path.split('/').pop()!, relativePath: path, rootId: 'root',
    createdAt: 1, importedAt: 1, size: 1, lastModified: 1, ...overrides,
  })
}

test('uses the full library and respects corrected series and order on both sides', async () => {
  await add('current', 'Other/10.cbz', { manualSeries: 'Orbit', manualVolume: 1, favorite: true })
  await add('moved', 'Orbit/2.cbz', { manualSeries: 'Other' })
  await add('later', 'Orbit/3.cbz', { manualVolume: 12 })
  await add('next', 'Orbit/010.cbz', { completedAt: 1 })
  expect(await nextInSeries('current')).toBe('next')
  expect(await nextInSeries('next')).toBe('later')
  expect(await nextInSeries('later')).toBeNull()
})

test('does not guess between duplicates or skip ahead past a tie', async () => {
  await add('first', 'Orbit/1.cbz')
  await add('a', 'Orbit/2.cbz')
  await add('b', 'Orbit/02.cbz')
  await add('last', 'Orbit/3.cbz')
  expect(await nextInSeries('last')).toBeNull()
  expect(await nextInSeries('first')).toBeNull()
  expect(await nextInSeries('a')).toBeNull()
})

test('distinguishes collection numbers from explicit issue numbers and reports the last known issue', async () => {
  await add('a', '648 Hunger Issue #1.cbz')
  await add('b', '649 Hunger Issue #2.cbz')
  await add('other', '650 Orbit Issue #2.cbz')
  expect(await nextInSeries('a')).toBe('b')
  expect(await findNextComic('b')).toBe('last')
  await add('copy', '651 Hunger Issue #2.cbz')
  expect(await findNextComic('a')).toBe('unknown')
})

test('requires a known book, series and numeric order', async () => {
  await add('special', 'Orbit/Special.cbz', { manualSeries: 'Orbit' })
  await add('unknown', 'Special.cbz', { manualVolume: 1 })
  await add('next', 'Orbit/2.cbz')
  expect(await nextInSeries('missing')).toBeNull()
  expect(await nextInSeries('special')).toBeNull()
  expect(await nextInSeries('unknown')).toBeNull()
})
