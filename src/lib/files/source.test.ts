import { afterEach, expect, test, vi } from 'vitest'
import { fromDrop, pick } from './source'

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
    expect(this.accept).toBe('.cbz')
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
