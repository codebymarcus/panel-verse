import { act, renderHook } from '@testing-library/react'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, expect, test, vi } from 'vitest'
import { openDb } from '@/lib/storage/db'
import { readBooks, writeBook } from '@/lib/storage/catalog'
import { useFavorites } from './use-library'

afterEach(() => vi.unstubAllGlobals())

const issue = { bookId: 'a', name: 'Issue.cbz', createdAt: 1, importedAt: 2, size: 4, lastModified: 1 }

test('a favorite survives reopening storage and preserves reading metadata', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  const db = await openDb()
  await writeBook(db, { ...issue, openedAt: 42 })
  db.close()
  const update = vi.fn()
  const { result } = renderHook(() => useFavorites(update))
  await act(() => result.current.toggle(issue))
  const reopened = await openDb()
  expect(await readBooks(reopened)).toMatchObject([{ bookId: 'a', favorite: true, openedAt: 42 }])
  reopened.close()
  expect(update).toHaveBeenCalledWith('a', true)
})

test('a failed write rolls back the star and reports the error', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  const update = vi.fn()
  const { result } = renderHook(() => useFavorites(update))
  await act(() => result.current.toggle(issue))
  expect(update.mock.calls).toEqual([['a', true], ['a', false]])
  expect(result.current.error).toMatch(/favorite/i)
})
