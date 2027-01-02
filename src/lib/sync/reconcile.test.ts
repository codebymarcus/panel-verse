import { IDBFactory } from 'fake-indexeddb'
import { expect, test, vi } from 'vitest'
import { newIdentity, serialize } from './record'
import { pair } from './pairing'
import { Interrupted, SimulatedStore, syncQueue } from './reconcile'

const identity = newIdentity()
const position = (index: number, completed = false) => ({ kind: 'position', index, completed, offset: 0 } as const)
const bookmarkId = crypto.randomUUID()
const put = (index: number, id = bookmarkId) => ({ kind: 'bookmark', action: 'put', bookmarkId: id, index } as const)
const remove = { kind: 'bookmark', action: 'delete', bookmarkId } as const

async function device() {
  const factory = new IDBFactory()
  const bookId = crypto.randomUUID()
  const copy = { bookId, source: { provider: 'local', account: 'device', item: bookId, revision: '1' } }
  await pair(identity, copy, 'confirmed', factory)
  const restart = () => syncQueue(identity, () => copy, factory)
  return { ...restart(), restart, copy }
}

test.each([true, false])('divergent completion survives restart and explicit resolution, A first %s', async aFirst => {
  const store = new SimulatedStore()
  const a = await device()
  const b = await device()
  const clock = vi.spyOn(Date, 'now')
  try {
    clock.mockReturnValue(9999999)
    await a.save(position(10, true))
    clock.mockReturnValue(1)
    await b.save(position(2))
  } finally { clock.mockRestore() }
  const [first, last] = aFirst ? [a, b] : [b, a]
  expect(await first.reconnect(store)).toBe('synced')
  expect(await last.reconnect(store)).toBe('conflict')
  const reopened = last.restart()
  const [choice] = (await reopened.snapshot()).conflicts
  expect(choice.local).toMatchObject(aFirst ? position(2) : position(10, true))
  expect(choice.remote).toMatchObject(aFirst ? position(10, true) : position(2))
  await reopened.choose(choice, aFirst ? 'local' : 'remote')
  await reopened.reconnect(store)
  await first.reconnect(store)
  expect(await first.snapshot()).toEqual(await reopened.snapshot())
  expect((await first.snapshot()).latest.position).toMatchObject(position(2))
})

test('identical concurrent changes converge without a prompt', async () => {
  const store = new SimulatedStore()
  const a = await device()
  const b = await device()
  await a.save(position(3))
  await b.save(position(3))
  await a.reconnect(store)
  expect(await b.reconnect(store)).toBe('synced')
  expect(await b.snapshot()).toEqual(await a.snapshot())
  expect(await store.history(identity)).toHaveLength(1)
})

test('intentional backward moves and repeated delivery preserve the last causal edit', async () => {
  const store = new SimulatedStore()
  const a = await device()
  const b = await device()
  const older = await a.save(position(12))
  await a.save(position(1))
  await a.reconnect(store)
  await store.append(serialize(older))
  expect(await store.history(identity)).toHaveLength(2)
  await b.reconnect(store)
  expect((await b.snapshot()).latest.position).toMatchObject(position(1))
  expect(await b.snapshot()).toEqual(await a.snapshot())
})

test.each([true, false])('delete versus edit keeps both choices and merges unrelated bookmarks, delete first %s', async deleteFirst => {
  const store = new SimulatedStore()
  const a = await device()
  const b = await device()
  const stale = await a.save(put(4))
  await a.reconnect(store)
  await b.reconnect(store)
  const other = crypto.randomUUID()
  const third = crypto.randomUUID()
  await Promise.all([a.save(remove), a.save(put(2, other)), b.save(put(7)), b.save(put(8, third))])
  const [first, last] = deleteFirst ? [a, b] : [b, a]
  await first.reconnect(store)
  expect(await last.reconnect(store)).toBe('conflict')
  const { latest, conflicts } = await last.snapshot()
  expect(latest[other]).toMatchObject(put(2, other))
  expect(latest[third]).toMatchObject(put(8, third))
  expect(conflicts).toHaveLength(1)
  await last.choose(conflicts[0], deleteFirst ? 'remote' : 'local')
  await last.reconnect(store)
  await store.append(serialize(stale))
  await first.reconnect(store)
  expect((await first.snapshot()).latest[bookmarkId]).toMatchObject(remove)
  expect(await first.snapshot()).toEqual(await last.snapshot())
})

test('bounded retries retain pending edits and recover a lost acknowledgement without duplication', async () => {
  const store = new SimulatedStore()
  const a = await device()
  const edit = await a.save(position(3))
  const append = store.append.bind(store)
  const fail = vi.spyOn(store, 'append').mockRejectedValue(new Interrupted())
  expect(await a.reconnect(store)).toBe('interrupted')
  expect(fail).toHaveBeenCalledTimes(3)
  expect((await a.restart().snapshot()).pending).toEqual([edit])
  fail.mockImplementationOnce(async json => {
    await append(json)
    throw new Interrupted()
  })
  expect(await a.restart().reconnect(store)).toBe('synced')
  expect(await store.history(identity)).toEqual([serialize(edit)])
  expect((await a.snapshot()).pending).toEqual([])
})

test('unsupported versions, invalidated pairs and truncated histories preserve saved data', async () => {
  const store = new SimulatedStore()
  const a = await device()
  await a.save(position(1))
  await a.reconnect(store)
  await a.save(position(2))
  const saved = await a.snapshot()
  const history = vi.spyOn(store, 'history')
  history.mockResolvedValueOnce(['{"version":2}']).mockResolvedValueOnce([])
  await expect(a.reconnect(store)).rejects.toThrow(/version/)
  await expect(a.reconnect(store)).rejects.toThrow(/History/)
  a.copy.source.revision = '2'
  expect(await a.reconnect(store)).toBe('quarantined')
  expect(history).toHaveBeenCalledTimes(2)
  expect(await a.snapshot()).toEqual(saved)
})

test('a racing write fails its revision check and a stale choice cannot erase a newer local edit', async () => {
  const store = new SimulatedStore()
  const a = await device()
  const b = await device()
  await a.save(position(4))
  await b.save(position(4, true))
  const append = store.append.bind(store)
  vi.spyOn(store, 'append').mockImplementationOnce(async json => {
    await b.reconnect(store)
    return append(json)
  })
  expect(await a.reconnect(store)).toBe('conflict')
  const [choice] = (await a.snapshot()).conflicts
  await a.save(position(3))
  await expect(a.choose(choice, 'remote')).rejects.toThrow(/Review/)
  expect((await a.snapshot()).pending).toHaveLength(2)
})
