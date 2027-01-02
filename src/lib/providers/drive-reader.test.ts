import { afterEach, expect, test, vi } from 'vitest'
import { openPageSource } from '../pages/source'
import { editionId, receive, saveCopy } from './drive-reader'

vi.mock('../pages/source', () => ({ openPageSource: vi.fn() }))
const target = { account: 'a', selection: 's', item: 'i', name: 'a.cbz', size: 42, revision: '1', path: 'a.cbz' }
afterEach(() => vi.unstubAllGlobals())

test('refuses insufficient space and oversize files before requesting bytes', async () => {
  const pull = vi.fn()
  vi.stubGlobal('drivePull', pull)
  const signal = new AbortController().signal
  await expect(receive(target, 41, signal, vi.fn())).rejects.toThrow(/space/)
  await expect(receive({ ...target, size: 2 ** 29 }, Infinity, signal, vi.fn())).rejects.toThrow(/256/)
  expect(pull).not.toHaveBeenCalled()
})

test('corrupt first page closes the decoder before any storage transaction', async () => {
  const close = vi.fn()
  const page = vi.fn().mockRejectedValue(Error('corrupt page'))
  vi.mocked(openPageSource).mockResolvedValue({ close, page, count: 1 })
  vi.stubGlobal('createImageBitmap', vi.fn())
  await expect(saveCopy('id', new File([], 'bad.cbz'), new AbortController().signal)).rejects.toThrow('corrupt page')
  expect(close).toHaveBeenCalledOnce()
})

test('selection changes retain position while revisions and accounts stay isolated', () => {
  const id = editionId('a', target)
  expect(editionId('a', { ...target, path: 'new/a.cbz' })).toBe(id)
  expect(editionId('b', target)).not.toBe(id)
  expect(editionId('a', { ...target, revision: '2' })).not.toBe(id)
})
