import { expect, test, vi } from 'vitest'
import { createPageCache } from './cache'

function setup(budget?: number) {
  const pending = new Map<number, (page: Blob) => void>()
  const page = vi.fn((index: number) => new Promise<Blob>(resolve => pending.set(index, resolve)))
  const cache = createPageCache({ count: 50, page }, budget)
  async function finish(index: number) {
    const resolve = pending.get(index)
    if (!resolve) throw Error('Missing page request ' + index)
    pending.delete(index)
    resolve(new Blob([String(index)]))
    await Promise.resolve()
  }
  return { cache, page, finish, pending }
}

test('a jump from 2 to 40 displays only 40 when replies arrive in reverse order', async () => {
  const { cache, finish } = setup()
  const first = cache.show(2)
  const last = cache.show(40)
  await finish(40)
  await finish(2)
  expect(await first).toBeNull()
  expect(await (await last)?.text()).toBe('40')
  await finish(41)
  await finish(39)
  expect(cache.size).toBe(3)
  await cache.show(41)
  expect(cache.size).toBe(2)
  cache.close()
  await finish(42)
  expect(cache.size).toBe(0)
})

test('caps work at two and replaces queued jumps with the latest visible page', async () => {
  const { cache, pending, finish } = setup()
  for (const index of [1, 8, 20, 30]) void cache.show(index)
  expect([...pending.keys()]).toEqual([1, 8])
  await finish(1)
  expect([...pending.keys()]).toEqual([8, 30])
  await finish(8)
  expect([...pending.keys()]).toEqual([30])
  cache.close()
})

test('pauses prefetch under byte pressure and reuses an in-flight neighbor', async () => {
  const { cache, finish, pending, page } = setup(2)
  void cache.show(10)
  await finish(10)
  expect(pending.size).toBe(0)
  void cache.show(0)
  await finish(0)
  const next = cache.show(1)
  await finish(1)
  expect(await (await next)?.text()).toBe('1')
  expect(page.mock.calls).toEqual([[10], [0], [1]])
  cache.close()
})

test('loads both visible pages before the two outer neighbors', async () => {
  const { cache, finish, pending } = setup()
  const pair = cache.showPages([3, 4])
  expect([...pending.keys()]).toEqual([3, 4])
  await finish(4)
  expect([...pending.keys()]).toEqual([3])
  await finish(3)
  const blobs = await Promise.all(pair)
  expect(await Promise.all(blobs.map(blob => blob?.text()))).toEqual(['3', '4'])
  await finish(5)
  await finish(2)
  expect(cache.size).toBe(4)
  await cache.show(4)
  expect(cache.size).toBe(3)
  cache.close()
})

test('a failed preload does not block a later explicit read', async () => {
  const page = vi.fn()
    .mockResolvedValueOnce(new Blob(['first']))
    .mockRejectedValueOnce(new Error('failed preload'))
    .mockResolvedValueOnce(new Blob(['second']))
  const cache = createPageCache({ count: 2, page })
  await cache.show(0)
  await Promise.resolve()
  expect(await (await cache.show(1))?.text()).toBe('second')
  expect(page.mock.calls).toEqual([[0], [1], [1]])
  cache.close()
})
