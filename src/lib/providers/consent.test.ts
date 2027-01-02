// @vitest-environment node
// D-04 executable example. No Google client, browser identity or persistent credentials.
import { expect, test, vi } from 'vitest'
import { ProviderError, type Edition, type SourceRef, type StorageProvider } from './contract'
import { readFile } from './file'

function simulatedDrive() {
  let session: { account: string; selected: Set<string> } | undefined
  const pins = new Map<string, File>()
  const download = vi.fn(async () => Uint8Array.of(1, 2))
  function authorize(ref: SourceRef) {
    if (!session || ref.provider !== 'drive' || ref.account !== session.account || !session.selected.has(ref.item)) {
      throw new ProviderError('denied')
    }
    return session
  }
  const provider: StorageProvider<Uint8Array<ArrayBuffer>> = {
    async metadata(ref) {
      authorize(ref)
      return { ...ref, name: 'Issue.cbz', revision: 'v1', size: 2, lastModified: 1 }
    },
    async read(ref: Edition) {
      const started = authorize(ref)
      const bytes = await download()
      if (started !== authorize(ref)) throw new ProviderError('denied')
      return bytes
    },
  }
  return {
    provider, download, pins,
    connect(account: string, picked: string[]) {
      if (picked.length) session = { account, selected: new Set(picked) }
    },
    disconnect() { session = undefined },
    async pin(ref: SourceRef) {
      const started = authorize(ref)
      const file = await readFile(provider, ref, new AbortController().signal)
      if (started !== authorize(ref)) throw new ProviderError('denied')
      pins.set(JSON.stringify([ref.account, ref.item]), file)
    },
  }
}

const comic = { provider: 'drive', account: 'A', item: 'one' }
const denied = { code: 'denied' }
const signal = new AbortController().signal

test('cancel grants nothing, browsing reads metadata only and switching accounts isolates selection', async () => {
  const drive = simulatedDrive()
  drive.connect('A', [])
  await expect(drive.pin(comic)).rejects.toMatchObject(denied)
  drive.connect('A', ['one'])
  expect(await drive.provider.metadata(comic, signal)).toMatchObject({ size: 2 })
  await expect(drive.pin({ ...comic, item: 'two' })).rejects.toMatchObject(denied)
  drive.connect('B', ['one'])
  await expect(drive.pin(comic)).rejects.toMatchObject(denied)
  expect(drive.download).not.toHaveBeenCalled()
})

test('temporary reads expire, explicit offline copies survive disconnect until removed', async () => {
  const drive = simulatedDrive()
  drive.connect('A', ['one'])
  await readFile(drive.provider, comic, signal)
  expect(drive.pins.size).toBe(0)
  await drive.pin(comic)
  drive.disconnect()
  await expect(drive.pin(comic)).rejects.toMatchObject(denied)
  expect([...drive.pins.values()][0].size).toBe(2)
  drive.pins.clear()
  expect(drive.pins.size).toBe(0)
})

test('revocation during a download prevents publication even after same-account reconnect', async () => {
  const drive = simulatedDrive()
  drive.connect('A', ['one'])
  drive.download.mockImplementationOnce(async () => {
    drive.disconnect()
    drive.connect('A', ['one'])
    return Uint8Array.of(1, 2)
  })
  await expect(drive.pin(comic)).rejects.toMatchObject(denied)
  expect(drive.pins.size).toBe(0)
})
