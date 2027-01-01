// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { numberedCbz } from '@/test/fixtures'
import type { Reply, Request } from '../archive/protocol'
import { openPageSource, type PageSource } from './source'

// Run the CBZ worker's real message handler in Node, keeping extraction asynchronous.
const terminate = vi.fn()
const requests: Request[] = []
let drained: Promise<void>

beforeEach(async () => {
  requests.length = 0
  terminate.mockClear()
  drained = Promise.resolve()
  vi.stubGlobal('onmessage', null)
  const { receive } = await import('../archive/archive.worker')
  vi.stubGlobal('Worker', class {
    onmessage!: (event: MessageEvent<Reply>) => void
    terminate = terminate
    constructor() {
      vi.stubGlobal('postMessage', (data: Reply) => this.onmessage(new MessageEvent('message', { data })))
    }
    postMessage(data: Request) {
      requests.push(data)
      drained = drained.then(() => receive(new MessageEvent('message', { data })))
    }
  })
})

afterEach(async () => {
  try { await drained } finally { vi.unstubAllGlobals() }
})

async function comic() {
  return new File([new Uint8Array(await numberedCbz(5))], 'numbered.CBZ')
}

test('opens a five-page CBZ and reads only requested, zero-based pages', async () => {
  const source: PageSource = await openPageSource(await comic())
  expect(source.count).toBe(5)
  for (const index of [-1, 5, 1.5, NaN]) await expect(source.page(index)).rejects.toThrow(RangeError)
  expect(requests.map(request => request.type)).toEqual(['open'])
  const first = await source.page(0)
  expect(first).toBeInstanceOf(Blob)
  expect(first.type).toBe('image/png')
  expect(await (await source.page(4)).bytes()).not.toEqual(await first.bytes())
  source.close()
})

test('rejects unsupported extensions before starting a decoder', async () => {
  await expect(openPageSource(new File([], 'old.epub'))).rejects.toThrow(/unsupported/i)
  expect(requests).toHaveLength(0)
})

test('rejects a damaged archive and releases its worker', async () => {
  await expect(openPageSource(new File(['broken'], 'broken.cbz'))).rejects.toThrow(/damaged/i)
  expect(terminate).toHaveBeenCalledOnce()
})

test('an already aborted signal prevents opening', async () => {
  const signal = AbortSignal.abort()
  await expect(openPageSource(await comic(), signal)).rejects.toBe(signal.reason)
  expect(requests).toHaveLength(0)
})

test.each(['close', 'abort'])('%s rejects outstanding and future reads and terminates once', async action => {
  const controller = new AbortController()
  const source = await openPageSource(await comic(), controller.signal)
  const pending = source.page(2)
  if (action === 'abort') controller.abort()
  else source.close()
  source.close()
  await expect(pending).rejects.toThrow(/closed/i)
  await expect(source.page(3)).rejects.toThrow(/closed/i)
  expect(terminate).toHaveBeenCalledOnce()
})
