import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { comicTitle } from '@/lib/pages/formats'
import { openDb } from '@/lib/storage/db'
import { updateBook } from '@/lib/storage/catalog'
import { savePosition, loadPosition } from '@/lib/storage/progress'
import { importedBooks } from './import'
import { scan } from './scan'
import { clearImports } from './import'
import { listRoots, rescan } from './rescan'

let files: string[]
let modified: number
let rootId: string
let bookId: string
let replacement: boolean
const root = Object.defineProperties({ name: 'Series' }, {
  values: { value: async function* () {
    for (const name of files) yield Object.defineProperties({ kind: 'file', name }, {
      getFile: { value: async () => {
        if (name === 'bad.cbz') throw Error('unreadable')
        return new File([name === 'new.cbz' ? 'extra' : 'data'], name, { lastModified: modified })
      } },
      isSameEntry: { value: async (other: { name: string }) => !replacement && name === other.name },
    })
  } },
}) as unknown as FileSystemDirectoryHandle

beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  files = ['first.cbz']
  modified = 1
  replacement = false
  for await (const event of scan(root, new AbortController().signal)) expect(event.type).toBe('added')
  const [book] = await importedBooks()
  rootId = book.rootId!
  bookId = book.bookId
  await savePosition({ bookId, index: 6, offset: .4 })
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

function sync(signal = new AbortController().signal, automatic = false) {
  return rescan(rootId, signal, { handle: root, automatic })
}

test('manual metadata survives a changed file and resets to root folder suggestions', async () => {
  files.push('Vol 002.cbz')
  await sync()
  const find = async () => (await importedBooks()).find(book => book.name === files[1])!
  const { bookId } = await find()
  const db = await openDb()
  const edits = { manualTitle: 'Second', manualSeries: 'Orbit', manualVolume: 7 }
  await updateBook(db, bookId, edits)
  modified++
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  expect((await sync()).updated).toBe(2)
  expect(await find()).toMatchObject({ ...edits, title: 'Second', inferredVolume: 2 })
  await updateBook(db, bookId, { manualTitle: undefined, manualSeries: undefined, manualVolume: undefined })
  expect(await find()).toMatchObject({ title: 'Vol 002', inferredSeries: 'Series', inferredVolume: 2 })
  db.close()
})

test('new files, unchanged repeat, missing and restored, with a persistent sync date', async () => {
  files.push('new.cbz')
  expect(await sync()).toMatchObject({ added: 1, unchanged: 1 })
  expect(await sync()).toMatchObject({ added: 0, unchanged: 2 })
  expect((await listRoots())[0].lastSynced).toBeGreaterThan(0)
  files.shift()
  expect((await sync()).missing).toBe(1)
  expect((await importedBooks()).find(b => b.bookId === bookId)?.availability).toBe('missing')
  expect(await loadPosition(bookId)).toMatchObject({ index: 6 })
  files.push('first.cbz')
  expect((await sync()).updated).toBe(1)
})

test('failed and cancelled scans never mark unseen files missing', async () => {
  files = ['bad.cbz']
  expect((await sync()).failed).toBe(1)
  files = ['new.cbz']
  const controller = new AbortController()
  await rescan(rootId, controller.signal, { handle: root, progress: () => controller.abort() })
  expect((await importedBooks()).filter(b => b.availability === 'missing')).toHaveLength(0)
  expect((await listRoots())[0].lastSynced).toBeUndefined()
})

test('confirmed rename keeps ID and position', async () => {
  files = ['renamed.cbz']
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(true)
  expect(await sync()).toMatchObject({ updated: 1, missing: 0 })
  expect(ask).toHaveBeenCalledOnce()
  expect(await importedBooks()).toMatchObject([{ bookId, title: 'renamed' }])
  expect(await loadPosition(bookId)).toMatchObject({ index: 6 })
})

test('startup never confirms a replacement and declining keeps the old record', async () => {
  replacement = true
  modified++
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
  expect(await sync(undefined, true)).toMatchObject({ failed: 1, updated: 0, missing: 0 })
  expect(ask).not.toHaveBeenCalled()
  expect((await sync()).failed).toBe(1)
  expect(ask).toHaveBeenCalledOnce()
  expect(await importedBooks()).toMatchObject([{ bookId, lastModified: 1 }])
  ask.mockReturnValue(true)
  expect((await sync()).updated).toBe(1)
  expect(await loadPosition(bookId)).toMatchObject({ index: 6 })
})

test('only a manual sync requests read permission', async () => {
  const request = vi.fn().mockResolvedValue('granted')
  const handle = Object.create(root, {
    queryPermission: { value: async () => 'prompt' },
    requestPermission: { value: request },
  })
  const signal = new AbortController().signal
  expect((await rescan(rootId, signal, { handle, automatic: true })).failed).toBe(1)
  expect(request).not.toHaveBeenCalled()
  expect((await rescan(rootId, signal, { handle })).unchanged).toBe(1)
  expect(request).toHaveBeenCalledWith({ mode: 'read' })
})

test('clear imports also unlinks roots so startup cannot refill the library', async () => {
  await clearImports()
  expect(await listRoots()).toEqual([])
  expect(await importedBooks()).toEqual([])
  expect((await loadPosition(bookId))?.index).toBe(6)
})

test('changes invalidate covers and page counts', async () => {
  const db = await openDb()
  const [book] = await importedBooks()
  const tx = db.transaction(['books', 'covers'], 'readwrite')
  tx.objectStore('books').put({ ...book, pageCount: 12 })
  tx.objectStore('covers').put({ bookId, blob: 'old' })
  db.close()
  modified++
  expect((await sync()).updated).toBe(1)
  expect((await importedBooks())[0].pageCount).toBeUndefined()
  const check = await openDb()
  const count = check.transaction('covers').objectStore('covers').count()
  await new Promise(resolve => { count.onsuccess = resolve })
  expect(count.result).toBe(0)
  check.close()
})

test('PDF rescan keeps same-stem comics separate and preserves a confirmed replacement ID', async () => {
  expect(comicTitle('Story.PDF')).toBe('Story')
  files.push('first.PDF', 'first.cbr')
  expect(await sync()).toMatchObject({ added: 2, unchanged: 1 })
  expect(await sync()).toMatchObject({ added: 0, unchanged: 3 })
  const find = async () => (await importedBooks()).find(book => book.name === 'first.PDF')!
  const pdf = await find()
  expect(pdf.bookId).not.toBe(bookId)
  expect(pdf.title).toBe('first')
  files = ['first.PDF']
  replacement = true
  modified++
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(true)
  expect(await sync()).toMatchObject({ updated: 1 })
  expect(ask).toHaveBeenCalledOnce()
  expect(ask).toHaveBeenCalledWith(expect.stringMatching(/first\.PDF.*changed.*bookmarks/i))
  expect(await find()).toMatchObject({ bookId: pdf.bookId, lastModified: modified })
  expect(await loadPosition(bookId)).toMatchObject({ index: 6 })
})

test('a PDF with matching size and date is not a renamed CBZ', async () => {
  files = ['first.pdf']
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(true)
  expect(await sync()).toMatchObject({ added: 1, missing: 1 })
  expect(ask).not.toHaveBeenCalled()
  const books = await importedBooks()
  expect(books.find(book => book.name === 'first.pdf')?.bookId).not.toBe(bookId)
})
