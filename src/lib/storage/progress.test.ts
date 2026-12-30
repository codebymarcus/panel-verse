import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { loadPosition, savePosition } from './progress'

beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()) })
afterEach(() => vi.unstubAllGlobals())

test('restores the latest page and fractional offset independently for each book', async () => {
  expect(await loadPosition('a')).toBeNull()
  await savePosition({ bookId: 'a', index: 6, offset: .4 })
  expect(await loadPosition('a')).toEqual({ bookId: 'a', index: 6, offset: .4 })
  expect(await loadPosition('b')).toBeNull()
  await savePosition({ bookId: 'a', index: 0, offset: 0 })
  expect(await loadPosition('a')).toMatchObject({ index: 0, offset: 0 })
})
