// @vitest-environment node
import { readFileSync } from 'node:fs'
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { openPageSource } from './source'
import { openCbr } from './cbr'
import type { Reply, Request } from '../archive/protocol'

const fixture = (name: string) => readFileSync('src/test/rar/' + name)
const comic = (name: string) => new File([fixture(name + '.rar')], 'book.cbr')
const terminate = vi.fn()

beforeAll(async () => {
  const { default: init } = await import('rars-decoder')
  await init({ module_or_path: readFileSync('node_modules/@bitplane/rars/browser/wasm/rars_wasm_bg.wasm') })
})

afterEach(() => { vi.unstubAllGlobals(); terminate.mockClear() })

async function useDecoder() {
  const { receive } = await import('./cbr.worker')
  vi.stubGlobal('Worker', class {
    terminate = terminate
    onmessage!: (event: MessageEvent<Reply>) => void
    postMessage(data: Request) {
      void receive(data).then(reply => {
        if (reply) this.onmessage(new MessageEvent('message', { data: reply }))
      })
    }
  })
}

test.each(['v4s-', 'v4s', 'v5s-', 'v5s'])('reads %s in numeric order on demand', async name => {
  await useDecoder()
  const source = await openCbr(comic(name))
  expect(source.count).toBe(2)
  const second = await source.page(1)
  const first = await source.page(0)
  expect(first.type).toBe('image/png')
  expect(Buffer.from(await first.arrayBuffer())).toEqual(fixture('2.png'))
  expect(Buffer.from(await second.arrayBuffer())).toEqual(fixture('10.png'))
  source.close()
  source.close()
  expect(terminate).toHaveBeenCalledOnce()
  await expect(source.page(0)).rejects.toThrow(/closed/)
})

test.each([
  ['secret', /unencrypted/],
  ['parts.part1', /single-volume/],
  ['huge', /128 MiB/],
] as const)('rejects %s before reading pages', async (name, message) => {
  await useDecoder()
  await expect(openCbr(comic(name))).rejects.toThrow(message)
})

test('duplicate paths keep separate member indices', async () => {
  await useDecoder()
  const source = await openCbr(comic('duplicate'))
  expect(source.count).toBe(2)
  expect(Buffer.from(await (await source.page(0)).arrayBuffer())).toEqual(fixture('2.png'))
  expect(Buffer.from(await (await source.page(1)).arrayBuffer())).toEqual(fixture('10.png'))
  source.close()
})

test('rejects encrypted, truncated and oversized input and can reopen', async () => {
  await useDecoder()
  await expect(openCbr(comic('encrypted'))).rejects.toThrow(/unencrypted/)
  await expect(openCbr(new File([fixture('v5s.rar').subarray(0, 80)], 'bad.cbr'))).rejects.toThrow(/complete/)
  await expect(openCbr({ size: 257 * 1024 ** 2 } as File)).rejects.toThrow(/256 MiB/)
  const valid = await openCbr(comic('v4s'))
  valid.close()
})

test.each(['open', 'page'])('abort terminates a worker blocked on %s', async phase => {
  vi.stubGlobal('Worker', class {
    terminate = terminate
    onmessage!: (event: MessageEvent<Reply>) => void
    postMessage(data: Request) {
      if (phase === 'page' && data.type === 'open') {
        this.onmessage(new MessageEvent('message', { data: { id: data.id, value: 1 } }))
      }
    }
  })
  const controller = new AbortController()
  const opening = openCbr(comic('v5s'), controller.signal)
  const pending = phase === 'open' ? opening : (await opening).page(0)
  controller.abort()
  await expect(pending).rejects.toThrow(/closed/)
  expect(terminate).toHaveBeenCalledOnce()
  await useDecoder()
  const next = await openCbr(comic('v5s'))
  expect((await next.page(0)).size).toBeGreaterThan(0)
  next.close()
})

test('rejects ZIP data disguised as a CBR through the shared reader', async () => {
  await useDecoder()
  const zip = new File([new Uint8Array([80, 75, 5, 6, ...Array(18).fill(0)])], 'Story.CBR')
  await expect(openPageSource(zip)).rejects.toThrow(/RAR4 or RAR5/)
  expect(terminate).toHaveBeenCalledOnce()
})
