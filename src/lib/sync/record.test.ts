import { expect, test } from 'vitest'
import { createRecord, newIdentity, parseRecord, serialize } from './record'

const identity = newIdentity()
const position = { kind: 'position', index: 0, offset: 0, completed: false } as const
const bookmarkId = crypto.randomUUID()
const privateFields = {
  bookId: 'local', name: 'Issue.cbz', path: '/private', handle: {}, archive: new Blob(),
  cover: new Blob(), token: 'secret', preferences: {}, statistics: {}, account: 'a', provider: 'drive',
  revision: 'private', completedAt: 1, toJSON: () => 'secret',
}

test('projects only permitted fields even from enriched local objects', () => {
  const record = createRecord({ ...identity, ...privateFields }, 0, { ...position, ...privateFields })
  const expected = { ...identity, ...position, version: 1, operationId: record.operationId, baseRevision: 0 }
  expect(record).toEqual(expected)
  const enriched = { ...record, ...privateFields, bookmarkId }
  expect(JSON.parse(serialize(enriched))).toEqual(expected)
  expect(parseRecord(serialize(record))).toEqual(expected)
})

test('completion is explicit even at a page boundary and retries keep the operation ID', () => {
  const done = createRecord(identity, 2, { ...position, offset: 1, completed: true })
  const restart = createRecord(identity, 3, position)
  expect(parseRecord(serialize(done))).toEqual(done)
  expect(parseRecord(serialize(restart))).toMatchObject({ completed: false, index: 0 })
  expect(restart.operationId).not.toBe(done.operationId)
})

test('bookmark deletion retains the stable ID and drops page and position fields', () => {
  const put = createRecord(identity, 4, { kind: 'bookmark', action: 'put', index: 6, bookmarkId })
  const remove = createRecord(identity, 5, { kind: 'bookmark', action: 'delete', bookmarkId })
  expect(parseRecord(serialize(put))).toEqual(put)
  const enriched = { ...remove, ...privateFields, index: 6, completed: true }
  expect(parseRecord(serialize(enriched))).toEqual({
    version: 1, ...identity, operationId: remove.operationId, baseRevision: 5,
    kind: 'bookmark', action: 'delete', bookmarkId,
  })
})

test.each([
  { version: 2 }, { baseRevision: -1 }, { index: 1.5 }, { index: Number.MAX_SAFE_INTEGER + 1 },
  { offset: -1 }, { offset: 1.01 }, { offset: null }, { completed: undefined }, { completed: 1 },
  { edition: 'Issue.cbz' }, { operationId: '' }, { syncBookId: '/private' }, { kind: 'preferences' },
  { token: 'secret' }, { action: 'delete' }, { kind: 'bookmark', action: 'put', bookmarkId },
])('rejects invalid or mixed input %j', fields => {
  expect(() => parseRecord(JSON.stringify({ ...createRecord(identity, 0, position), ...fields }))).toThrow()
})

test('rejects invalid outgoing values before JSON coercion', () => {
  expect(() => createRecord(identity, 0, { ...position, offset: NaN })).toThrow()
  expect(() => createRecord(identity, 0, { kind: 'bookmark', action: 'delete', bookmarkId: 'path' })).toThrow()
})
