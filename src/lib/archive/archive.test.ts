// @vitest-environment node
import { afterEach, expect, test, vi } from 'vitest'
import { numberedCbz } from '@/test/fixtures'
import { openArchive } from './archive'
import type { Request, Reply } from './protocol'

class TestWorker {
  onmessage!: (event: { data: Reply }) => void
  onerror!: (event: { message: string }) => void
  requests: Request[] = []
  terminate = vi.fn()
  postMessage(request: Request) {
    this.requests.push(request)
    if (request.type === 'open') this.reply(request.id, 3)
  }
  reply(id: number, value: number | Blob) {
    this.onmessage({ data: { id, value } })
  }
}

function setup() {
  const worker = new TestWorker()
  vi.stubGlobal('Worker', class { constructor() { return worker } })
  return worker
}

afterEach(() => { vi.unstubAllGlobals() })
const file = new File([], 'test.cbz')

test('aborting during indexing disposes the worker before it can reply', async () => {
  const worker = setup()
  worker.reply = vi.fn()
  const controller = new AbortController()
  const opening = openArchive(file, controller.signal)
  controller.abort()
  await expect(opening).rejects.toThrow(/closed/i)
  expect(worker.terminate).toHaveBeenCalledOnce()
})

test('worker reads a numbered CBZ and returns a PNG only on request', async () => {
  const replies: Reply[] = []
  vi.stubGlobal('postMessage', (reply: Reply) => replies.push(reply))
  vi.stubGlobal('onmessage', null)
  const { receive } = await import('./archive.worker')
  const dispatch = (data: Request) => receive(new MessageEvent('message', { data }))
  const bytes = await numberedCbz(4)
  const book = new File([new Uint8Array(bytes)], 'pages.cbz')
  await dispatch({ type: 'open', file: book, id: 1 })
  expect(replies).toEqual([{ id: 1, value: 4 }])
  await dispatch({ type: 'page', index: 2, id: 2 })
  const result = replies[1]
  expect(result).toMatchObject({ id: 2, value: expect.any(Blob) })
  if (!('value' in result) || !(result.value instanceof Blob)) throw Error('Expected PNG')
  expect(result.value.type).toBe('image/png')
  expect([...await result.value.slice(0, 4).bytes()]).toEqual([137, 80, 78, 71])
  await dispatch({ type: 'close', id: 3 })
})

test('opening only indexes and requesting page 2 extracts only page 2', async () => {
  const worker = setup()
  const archive = await openArchive(file)
  expect(archive.count).toBe(3)
  expect(worker.requests.map(r => r.type)).toEqual(['open'])
  const page = archive.page(2)
  expect(worker.requests.slice(1)).toEqual([{ type: 'page', index: 2, id: expect.any(Number) }])
  const image = new Blob(['test'])
  worker.reply(worker.requests[1].id, image)
  expect(await page).toBe(image)
  archive.close()
})

test('routes concurrent replies by id and rejects invalid indices locally', async () => {
  const worker = setup()
  const archive = await openArchive(file)
  for (const index of [-1, 3, 1.5, NaN]) await expect(archive.page(index)).rejects.toThrow(RangeError)
  expect(worker.requests).toHaveLength(1)
  const first = archive.page(0)
  const second = archive.page(1)
  worker.reply(worker.requests[2].id, new Blob(['second']))
  worker.reply(worker.requests[1].id, new Blob(['first']))
  expect(await (await first).text()).toBe('first')
  expect(await (await second).text()).toBe('second')
  archive.close()
})

test('closing rejects pending and future calls and terminates once', async () => {
  const worker = setup()
  const archive = await openArchive(file)
  const pending = archive.page(1)
  archive.close()
  archive.close()
  await expect(pending).rejects.toThrow(/closed/i)
  await expect(archive.page(0)).rejects.toThrow(/closed/i)
  expect(worker.requests.at(-1)?.type).toBe('close')
  expect(worker.terminate).toHaveBeenCalledOnce()
})

test('a worker crash rejects pending reads', async () => {
  const worker = setup()
  const archive = await openArchive(file)
  const page = archive.page(0)
  worker.onerror({ message: 'worker failed' })
  await expect(page).rejects.toThrow(/worker failed/)
  expect(worker.terminate).toHaveBeenCalledOnce()
})
