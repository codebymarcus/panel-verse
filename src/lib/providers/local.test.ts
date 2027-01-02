import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openBook } from '@/app/open-book'
import { importedBooks, selectImports } from '@/features/library/api/import'
import { reconnect } from '@/features/library/api/reconnect'
import { listBookmarks, toggleBookmark } from '../storage/bookmarks'
import { writeBook } from '../storage/catalog'
import { openDb, resolveBook } from '../storage/db'
import { loadPosition, savePosition } from '../storage/progress'
import { dropLocal, localSource } from './local'

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()))
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

test.each(['cbz', 'cbr', 'pdf'])('legacy %s survives drop, reload, Locate and repeat import', async ext => {
  const file = new File(['data'], 'Issue.' + ext, { lastModified: 123 })
  const bookId = 'legacy'
  const db = await openDb()
  await writeBook(db, { bookId, name: file.name, size: 4, lastModified: 123, createdAt: 1, importedAt: 2, openedAt: 3 })
  db.close()
  await savePosition({ bookId, index: 5, offset: .3 })
  await toggleBookmark(bookId, 2)
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  vi.stubGlobal('fetch', vi.fn())
  const createWritable = vi.fn()
  const handle = Object.defineProperties({ name: file.name }, {
    getFile: { value: async () => file },
    isSameEntry: { value: async (other: FileSystemFileHandle) => other.name === file.name },
    createWritable: { value: createWritable },
  })
  vi.stubGlobal('showOpenFilePicker', async () => [handle])
  expect(await resolveBook(await dropLocal([file] as unknown as FileList))).toBe(bookId)
  const restored = await openBook(bookId, { automatic: true, file })
  expect(restored.file).toBe(file)
  expect(restored.linkedBookId).toBe(bookId)
  await expect(openBook(bookId)).rejects.toThrow(/Locate/)
  const located = await reconnect(bookId)
  expect(await resolveBook(located!)).toBe(bookId)
  expect(await selectImports()).toMatchObject({ existing: 1, added: 0 })
  expect(await importedBooks()).toMatchObject([{ bookId, openedAt: 3 }])
  expect(await loadPosition(bookId)).toMatchObject({ index: 5, offset: .3 })
  expect(await listBookmarks(bookId)).toEqual([2])
  expect(createWritable).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
})

test('only interactive recovery requests read access and takes one snapshot', async () => {
  const file = new File(['data'], 'Issue.cbz')
  const getFile = vi.fn(async () => file)
  const requestPermission = vi.fn(async () => 'granted')
  const handle = { getFile, queryPermission: async () => 'prompt', requestPermission } as unknown as FileSystemFileHandle
  await expect(localSource(handle, { access: 'automatic' })).rejects.toThrow(/access/i)
  expect(requestPermission).not.toHaveBeenCalled()
  expect(getFile).not.toHaveBeenCalled()
  const source = await localSource(handle, { access: 'interactive' })
  expect(source.file).toBe(file)
  expect(source.handle).toBe(handle)
  expect(requestPermission).toHaveBeenCalledWith({ mode: 'read' })
  expect(getFile).toHaveBeenCalledOnce()
})
