import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openDatabase, resolveBook } from './db'
import { IDBFactory } from 'fake-indexeddb'
import { loadPosition } from './progress'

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

test('reopening a Phase 1 database preserves the book handle, ID and fractional progress', async () => {
  const source = comic('handoff')
  const position = { bookId: 'a', index: 6, offset: .4 }
  // Freeze the original schema independently of the current database opener.
  await new Promise<void>((resolve, reject) => {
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
    request.onsuccess = () => {
      request.result.close()
      resolve()
    }
  })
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
  const db = await openDatabase()
  expect(db.version).toBe(1)
  for (const table of ['books', 'positions']) {
    expect(db.transaction(table).objectStore(table).keyPath).toBe('bookId')
  }
  db.close()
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
