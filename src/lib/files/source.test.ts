import { afterEach, expect, test, vi } from 'vitest'
import { fromDrop, pick, reopen } from './source'

test('Read requests read-only access again when Chrome resets permissions', async () => {
  const requestPermission = vi.fn().mockResolvedValue('granted')
  const handle = { queryPermission: async () => 'prompt', requestPermission, getFile: async () => comic }
  expect((await reopen(handle as unknown as FileSystemFileHandle)).file).toBe(comic)
  expect(requestPermission).toHaveBeenCalledWith({ mode: 'read' })
})

test('denied access offers to locate the original without reading it', async () => {
  const handle = { queryPermission: async () => 'denied', getFile: vi.fn() }
  await expect(reopen(handle as unknown as FileSystemFileHandle)).rejects.toThrow(/locate/i)
  expect(handle.getFile).not.toHaveBeenCalled()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const comic = new File([], 'Original.CbZ')

test('returns null on cancellation', async () => {
  vi.stubGlobal('showOpenFilePicker', vi.fn().mockRejectedValue(new DOMException('', 'AbortError')))
  expect(await pick()).toBeNull()
})

test('keeps the native handle with the selected file', async () => {
  const handle = { getFile: async () => comic }
  vi.stubGlobal('showOpenFilePicker', async () => [handle])
  expect(await pick()).toEqual({ file: comic, handle })
})

test('fallback accepts a file and handles cancellation on a later selection', async () => {
  vi.stubGlobal('showOpenFilePicker', undefined)
  vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementationOnce(function (this: HTMLInputElement) {
    expect(this.accept).toBe('.cbz,.cbr,.pdf')
    Object.defineProperty(this, 'files', { value: [comic] })
    this.dispatchEvent(new Event('change'))
  }).mockImplementationOnce(function (this: HTMLInputElement) {
    this.dispatchEvent(new Event('cancel'))
  })
  expect((await pick())?.file).toBe(comic)
  expect(await pick()).toBeNull()
})

test('rejects empty, multiple and unsupported drops', () => {
  for (const files of [[], [comic, comic], [new File([], 'comic.cbz.exe')]]) {
    expect(() => fromDrop(files as unknown as FileList)).toThrow(/one CBZ/i)
  }
})

test.each(['Issue.CBR', 'Story.PDF'])('the native picker and a single drop accept %s', async name => {
  const file = new File([], name)
  const picker = vi.fn().mockResolvedValue([file])
  vi.stubGlobal('showOpenFilePicker', picker)
  expect((await pick())?.file).toBe(file)
  expect(picker.mock.calls[0][0].types[0].accept).toEqual({
    'application/zip': ['.cbz'], 'application/vnd.rar': ['.cbr'], 'application/pdf': ['.pdf'],
  })
  expect(fromDrop([file] as unknown as FileList).file).toBe(file)
})
