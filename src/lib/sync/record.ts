/** Random IDs shared during pairing. Neither field is a catalog or provider key. */
export type SyncIdentity = Readonly<{ syncBookId: string; edition: string }>
type Header = SyncIdentity & { version: 1; operationId: string; baseRevision: number }
export type Change =
  | { kind: 'position'; index: number; offset: number; completed: boolean }
  | { kind: 'bookmark'; bookmarkId: string; action: 'put'; index: number }
  | { kind: 'bookmark'; bookmarkId: string; action: 'delete' }

export type SyncRecord = Header & Change

export function newIdentity(): SyncIdentity {
  return { syncBookId: crypto.randomUUID(), edition: crypto.randomUUID() }
}

function id(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)) {
    throw new Error('Invalid sync ID')
  }
  return value
}

export function identityOf(value: SyncIdentity): SyncIdentity {
  return { syncBookId: id(value.syncBookId), edition: id(value.edition) }
}

function integer(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('Invalid sync integer')
  return value
}

// Construct a fresh object from primitives. Never spread caller data into the wire format.
function project(value: unknown): SyncRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid sync record')
  const row = value as Record<string, unknown>
  if (row.version !== 1) throw new Error('Unsupported sync version')
  const header: Header = {
    version: 1, syncBookId: id(row.syncBookId), edition: id(row.edition),
    operationId: id(row.operationId), baseRevision: integer(row.baseRevision),
  }
  if (row.kind === 'position') {
    const { offset, completed } = row
    if (typeof offset !== 'number' || !Number.isFinite(offset) || offset < 0 || offset > 1 ||
        typeof completed !== 'boolean') throw new Error('Invalid sync position')
    return { ...header, kind: 'position', index: integer(row.index), offset, completed }
  }
  if (row.kind === 'bookmark') {
    const bookmarkId = id(row.bookmarkId)
    if (row.action === 'delete') return { ...header, kind: 'bookmark', bookmarkId, action: 'delete' }
    if (row.action === 'put') return { ...header, kind: 'bookmark', bookmarkId, action: 'put', index: integer(row.index) }
  }
  throw new Error('Invalid sync change')
}

export function createRecord(identity: SyncIdentity, baseRevision: number, change: Change): SyncRecord {
  return project({ ...change, ...identityOf(identity), version: 1, operationId: crypto.randomUUID(), baseRevision })
}

export function serialize(record: SyncRecord): string {
  return JSON.stringify(project(record))
}

export function parseRecord(json: string): SyncRecord {
  const value: unknown = JSON.parse(json)
  const record = project(value)
  if (Object.keys(value as object).length !== Object.keys(record).length) throw new Error('Unexpected sync fields')
  return record
}
