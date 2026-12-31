import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { listBookmarks, toggleBookmark } from './bookmarks'

beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()) })
afterEach(() => vi.unstubAllGlobals())

test('bookmarks survive reopening the database in page order and stay local to a comic', async () => {
  expect(await toggleBookmark('a', 4)).toBe(true)
  expect(await listBookmarks('b')).toEqual([])
  await toggleBookmark('a', 10)
  await toggleBookmark('a', 0)
  expect(await listBookmarks('a')).toEqual([0, 4, 10])
  expect(await toggleBookmark('a', 4)).toBe(false)
  expect(await listBookmarks('a')).toEqual([0, 10])
})

test('concurrent toggles serialize and invalid indices are rejected', async () => {
  await Promise.all([toggleBookmark('a', 1), toggleBookmark('a', 1)])
  expect(await listBookmarks('a')).toEqual([])
  await expect(toggleBookmark('a', -1)).rejects.toThrow()
})
