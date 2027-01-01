import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { importedBooks } from './import'
import { scan } from './scan'

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()))
afterEach(() => vi.unstubAllGlobals())

function entry(path: string, children?: FileSystemHandle[]): FileSystemHandle {
  return Object.defineProperties({
    path, name: path.split('/').pop(), kind: children ? 'directory' : 'file',
  }, {
    values: { value: async function* () { yield* children ?? [] } },
    isSameEntry: { value: async (other: { path: string }) => other.path === path },
    getFile: { value: async () => {
      if (path.includes('bad')) throw new Error('Denied')
      return new File([], path.split('/').pop()!, { lastModified: 1 })
    } },
  }) as unknown as FileSystemHandle
}

function folder(...items: FileSystemHandle[]) {
  return entry('Comics', items) as FileSystemDirectoryHandle
}

async function collect(root: FileSystemDirectoryHandle) {
  const events = []
  for await (const event of scan(root, new AbortController().signal)) events.push(event)
  return events
}

test('walks subfolders, ignores unrelated files and reuses links across scans', async () => {
  const root = folder(entry('A', [entry('A/1.cbz'), entry('A/thumb.jpg')]), entry('B', [entry('B/2.CBZ')]))
  const first = await collect(root)
  expect(first.map(event => event.path)).toEqual(['A/1.cbz', 'B/2.CBZ'])
  expect(first.map(event => event.type)).toEqual(['added', 'added'])
  expect((await collect(root)).map(event => event.type)).toEqual(['existing', 'existing'])
  const books = await importedBooks()
  expect(books.map(book => book.relativePath)).toEqual(['A/1.cbz', 'B/2.CBZ'])
  expect(books[0].rootId).toBeTruthy()
  expect(books[1].rootId).toBe(books[0].rootId)
})

test('keeps importing siblings after an inaccessible file', async () => {
  expect(await collect(folder(entry('bad.cbz'), entry('good.cbz')))).toMatchObject([
    { type: 'error', path: 'bad.cbz' }, { type: 'added', path: 'good.cbz' },
  ])
})

test('cancellation preserves committed books and stops the next import', async () => {
  const controller = new AbortController()
  const iterator = scan(folder(entry('one.cbz'), entry('two.cbz')), controller.signal)
  expect((await iterator.next()).value).toMatchObject({ type: 'added' })
  controller.abort()
  expect((await iterator.next()).done).toBe(true)
  expect(await importedBooks()).toHaveLength(1)
})

test('rescans matching CBZ and CBR stems independently', async () => {
  const root = folder(entry('Story.cbz'), entry('Story.CBR'), entry('Story.cbr.tmp'))
  expect((await collect(root)).map(event => event.path)).toEqual(['Story.cbz', 'Story.CBR'])
  expect((await collect(root)).map(event => event.type)).toEqual(['existing', 'existing'])
  expect(await importedBooks()).toHaveLength(2)
})
