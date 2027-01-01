import { comicTitle, formatOf } from '@/lib/pages/formats'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { resolveBook } from '@/lib/storage/db'
import { savePosition, loadPosition } from '@/lib/storage/progress'
import { clearImports, importFiles, importedBooks, selectImports } from './import'

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function comic(folder: string, name = 'Issue.CBZ') {
  const file = new File(['data'], name, { lastModified: 123 })
  const handle = Object.defineProperties({ folder }, {
    isSameEntry: { value: async (other: { folder: string }) => other.folder === folder },
    getFile: { value: async () => file },
  }) as unknown as FileSystemFileHandle
  return { file, handle }
}

test('deduplicates within and across imports while keeping same-named files separate', async () => {
  const a = comic('A')
  expect(await importFiles([a, a, comic('B')])).toEqual({ added: 2, existing: 1, failed: 0, cancelled: 0 })
  expect(await importedBooks()).toHaveLength(2)
  expect(await importFiles([comic('A')])).toMatchObject({ existing: 1, added: 0 })
  expect(await importedBooks()).toHaveLength(2)
})

test('clearing imports keeps progress and lets the same files count as new imports', async () => {
  const a = comic('A')
  await importFiles([a, comic('B')])
  const bookId = await resolveBook(a)
  await savePosition({ bookId, index: 6, offset: .4 })
  await clearImports()
  expect(await importedBooks()).toHaveLength(0)
  expect(await importFiles([a])).toMatchObject({ added: 1, existing: 0 })
  expect(await importedBooks()).toMatchObject([{ bookId }])
  expect(await loadPosition(bookId)).toMatchObject({ index: 6, offset: .4 })
})

test('importing a previously read comic preserves its ID and position', async () => {
  const source = comic('A')
  const bookId = await resolveBook(source)
  await savePosition({ bookId, index: 6, offset: .4 })
  expect(await importedBooks()).toHaveLength(0)
  await importFiles([source])
  expect(await importedBooks()).toMatchObject([{ bookId }])
  expect(await loadPosition(bookId)).toMatchObject({ index: 6, offset: .4 })
})

test('plain files need confirmation before linking and bad extensions are skipped', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(true).mockReturnValueOnce(false)
  const plain = () => ({ file: comic('A').file })
  const result = await importFiles([plain(), { file: new File([], 'bad.txt') }, plain(), plain()])
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(result).toMatchObject({ added: 2, existing: 1, failed: 1 })
})

test('native multi-select continues after an unreadable file and handles cancellation', async () => {
  const picker = vi.fn().mockResolvedValueOnce([
    { getFile: async () => { throw new Error('denied') } }, comic('B').handle,
  ]).mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'))
  vi.stubGlobal('showOpenFilePicker', picker)
  expect(await selectImports()).toMatchObject({ added: 1, failed: 1 })
  expect(picker).toHaveBeenCalledWith(expect.objectContaining({ multiple: true }))
  expect(await selectImports()).toMatchObject({ cancelled: 1, failed: 0 })
})

test('the file input fallback supports multi-select', async () => {
  vi.stubGlobal('showOpenFilePicker', undefined)
  vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
    expect(this.multiple).toBe(true)
    Object.defineProperty(this, 'files', { value: [comic('A').file, new File([], 'two.cbz')] })
    this.dispatchEvent(new Event('change'))
  })
  expect(await selectImports()).toMatchObject({ added: 2 })
})

test('imports CBR and CBZ with matching titles as separate comics', async () => {
  expect(formatOf('Story.CBR')).toBe('cbr')
  expect(comicTitle('Story.CBR')).toBe('Story')
  const files = ['Story.CBR', 'Story.cbz'].map(name => comic(name, name))
  expect(await importFiles(files)).toMatchObject({ added: 2 })
  expect(await importFiles(files)).toMatchObject({ existing: 2 })
  const [first, second] = await importedBooks()
  await savePosition({ bookId: first.bookId, index: 2, offset: 0 })
  expect(await loadPosition(second.bookId)).toBeFalsy()
})
