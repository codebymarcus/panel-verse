// @vitest-environment node
import { expect, test, vi } from 'vitest'
import { capabilities, ProviderError, sameSource, type StorageProvider } from './contract'
import { readFile } from './file'

const first = { provider: 'fake', account: 'a', item: '1', revision: 'v1', name: 'Issue.cbz', size: 2, lastModified: 100 }
const items = [first, { ...first, account: 'b' }, { ...first, item: '2' }]

function fake(): StorageProvider<Uint8Array<ArrayBuffer>> {
  return {
    async metadata(ref) {
      const item = items.find(entry => sameSource(entry, ref))
      if (!item) throw new DOMException('', 'NotFoundError')
      return item
    },
    async read(edition) {
      const index = items.findIndex(entry => sameSource(entry, edition))
      if (items[index]?.revision !== edition.revision) throw new ProviderError('changed')
      return Uint8Array.of(index, 42)
    },
  }
}

const signal = new AbortController().signal

test('falls back to complete reads and separates same-name comics and accounts', async () => {
  const provider = fake()
  expect(capabilities(provider)).toEqual([])
  for (const [index, item] of items.entries()) {
    const file = await readFile(provider, item, signal)
    expect(file.name).toBe(first.name)
    expect(file.lastModified).toBe(100)
    expect(await file.bytes()).toEqual(Uint8Array.of(index, 42))
  }
  expect(sameSource(first, { ...first, provider: 'other' })).toBe(false)
})

test('rename preserves identity and a stale revision cannot be read', async () => {
  const provider = fake()
  const renamed = { ...first, name: 'New.cbz' }
  provider.metadata = async () => renamed
  expect((await readFile(provider, first, signal)).name).toBe(renamed.name)
  provider.metadata = async () => ({ ...renamed, revision: 'old' })
  await expect(readFile(provider, first, signal)).rejects.toMatchObject({ code: 'changed' })
})

test('passes a local file through unchanged', async () => {
  const file = new File(['ab'], first.name, { lastModified: first.lastModified })
  expect(await readFile({ ...fake(), read: async () => file }, first, signal)).toBe(file)
})

test('rejects missing and wrong-account metadata before reading', async () => {
  const provider = fake()
  const read = vi.spyOn(provider, 'read')
  await expect(readFile(provider, { ...first, item: 'gone' }, signal)).rejects.toMatchObject({ code: 'missing' })
  provider.metadata = async () => items[1]
  await expect(readFile(provider, first, signal)).rejects.toMatchObject({ code: 'changed' })
  expect(read).not.toHaveBeenCalled()
})

test.each([
  [new DOMException('', 'NotAllowedError'), 'denied'],
  [new ProviderError('offline'), 'offline'],
  [new Error('internal detail'), 'failed'],
] as const)('normalizes %s to %s', async (error, code) => {
  const provider = fake()
  provider.read = async () => { throw error }
  await expect(readFile(provider, first, signal)).rejects.toMatchObject({ code })
})

test('discards a late result even when the adapter ignores cancellation', async () => {
  const controller = new AbortController()
  const provider = fake()
  provider.read = async () => {
    controller.abort()
    return Uint8Array.of(1, 2)
  }
  await expect(readFile(provider, first, controller.signal)).rejects.toMatchObject({ code: 'cancelled' })
})

test('closes the stream on cancellation without retrying a complete download', async () => {
  const controller = new AbortController()
  const provider = fake()
  const read = vi.spyOn(provider, 'read')
  const close = vi.fn()
  provider.stream = async function* () {
    try {
      yield Uint8Array.of(1)
      controller.abort()
      yield Uint8Array.of(2)
    } finally {
      close()
    }
  }
  expect(capabilities(provider)).toEqual(['stream'])
  await expect(readFile(provider, first, controller.signal)).rejects.toMatchObject({ code: 'cancelled' })
  expect(close).toHaveBeenCalledOnce()
  expect(read).not.toHaveBeenCalled()
})

test('assembles only complete streams in order', async () => {
  const provider = fake()
  provider.stream = async function* () { yield Uint8Array.of(1) }
  await expect(readFile(provider, first, signal)).rejects.toMatchObject({ code: 'changed' })
  provider.stream = async function* () {
    yield Uint8Array.of(1)
    yield Uint8Array.of(2)
  }
  expect(await (await readFile(provider, first, signal)).bytes()).toEqual(Uint8Array.of(1, 2))
})
