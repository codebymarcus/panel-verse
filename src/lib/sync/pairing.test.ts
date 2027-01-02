import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { newIdentity } from './record'
import { identityFor, pair, resolveIdentity, unpair } from './pairing'

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()))
afterEach(() => vi.unstubAllGlobals())

const identity = newIdentity()
const local = (bookId: string) => ({
  bookId, source: { provider: 'local', account: 'device', item: bookId, revision: '[100,123]' },
})
const copy = local('a')
const drive = { provider: 'drive', account: 'one', item: 'issue', revision: '1' }

test('two devices explicitly pair different catalog IDs with one portable edition', async () => {
  const first = indexedDB
  await expect(pair(identity, copy, copy.source)).rejects.toThrow(/Confirm/)
  expect(await identityFor(copy)).toBeNull()
  await pair(identity, copy, 'confirmed')
  const portable = await identityFor(copy)
  expect(portable).toEqual(identity)
  vi.stubGlobal('indexedDB', new IDBFactory())
  const second = local('b')
  expect(await resolveIdentity(portable!, [second])).toEqual({ status: 'quarantined', reason: 'unknown' })
  await pair(portable!, second, 'confirmed')
  expect(await resolveIdentity(identity, [second])).toEqual({ status: 'matched', bookId: 'b' })
  vi.stubGlobal('indexedDB', first)
  expect(await resolveIdentity(identity, [copy])).toEqual({ status: 'matched', bookId: 'a' })
})

test('ambiguous pairings block both directions until resolved explicitly', async () => {
  await pair(identity, copy, 'confirmed')
  await expect(pair(newIdentity(), copy, 'confirmed')).rejects.toThrow()
  await pair(identity, local('b'), 'confirmed')
  expect(await resolveIdentity(identity, [copy])).toEqual({ status: 'quarantined', reason: 'ambiguous' })
  expect(await identityFor(copy)).toBeNull()
  await unpair('b')
  expect(await identityFor(copy)).toEqual(identity)
  expect(await resolveIdentity(identity, [])).toMatchObject({ status: 'quarantined' })
  expect(await resolveIdentity({ ...identity, edition: crypto.randomUUID() }, [copy])).toMatchObject({ reason: 'unknown' })
})

test.each(['provider', 'account', 'item', 'revision'])('requires verified provider %s and rechecks on lookup', async field => {
  const remote = { bookId: 'a', source: drive }
  const other = { ...drive, [field]: 'different' }
  await expect(pair(identity, remote, other)).rejects.toThrow(/Unverified/)
  await expect(pair(identity, remote, 'confirmed')).rejects.toThrow(/Unverified/)
  await pair(identity, remote, drive)
  expect(await identityFor(remote)).toEqual(identity)
  const changed = { ...remote, source: other }
  expect(await identityFor(changed)).toBeNull()
  expect(await resolveIdentity(identity, [changed])).toEqual({ status: 'quarantined', reason: 'changed' })
})
