import { sameSource, type Edition } from '../providers/contract'
import { identityOf, type SyncIdentity } from './record'

// Supplied by the trusted local catalog or adapter, never by a received record.
export type Copy = { bookId: string; source: Edition }
type Binding = SyncIdentity & Copy
type Match = { status: 'matched'; bookId: string } |
  { status: 'quarantined'; reason: 'unknown' | 'ambiguous' | 'changed' }

function sameEdition(a: Edition, b: Edition) {
  return sameSource(a, b) && a.revision === b.revision
}

// Separate from the offline library. Opening a comic never creates a sync database.
export function openSyncDb(factory: IDBFactory) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = factory.open('panel-verse-sync', 2)
    request.onupgradeneeded = event => {
      request.result.createObjectStore('edits')
      if (event.oldVersion >= 1) return
      const store = request.result.createObjectStore('bindings', { keyPath: 'bookId' })
      store.createIndex('identity', ['syncBookId', 'edition'])
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}

async function bindings<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>, factory = indexedDB) {
  const db = await openSyncDb(factory)
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('bindings', mode)
      const result = run(tx.objectStore('bindings'))
      tx.oncomplete = () => resolve(result.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}

export async function pair(identity: SyncIdentity, copy: Copy, proof: 'confirmed' | Edition, factory = indexedDB) {
  const { bookId, source } = copy
  const { provider, account, item, revision } = source
  if (!bookId || !provider || !account || !item || !revision) throw new Error('Incomplete edition')
  if (provider === 'local') {
    if (proof !== 'confirmed' || item !== bookId) throw new Error('Confirm this local copy')
  } else if (proof === 'confirmed' || !sameEdition(source, proof)) {
    throw new Error('Unverified provider edition')
  }
  const row: Binding = { ...identityOf(identity), bookId, source: { provider, account, item, revision } }
  // Never overwrite a previous pairing implicitly.
  await bindings('readwrite', store => store.add(row), factory)
}

export async function unpair(bookId: string) {
  await bindings('readwrite', store => store.delete(bookId))
}

export async function identityFor(copy: Copy): Promise<SyncIdentity | null> {
  const row: Binding | undefined = await bindings('readonly', store => store.get(copy.bookId))
  if (!row || !sameEdition(row.source, copy.source)) return null
  const match = await resolveIdentity(row, [copy])
  return match.status === 'matched' && match.bookId === copy.bookId ? identityOf(row) : null
}

/** Quarantined edits must stay pending. Never guess from filenames or apply to a replacement. */
export async function resolveIdentity(identity: SyncIdentity, current: readonly Copy[], factory = indexedDB): Promise<Match> {
  const { syncBookId, edition } = identityOf(identity)
  const rows: Binding[] = await bindings('readonly', store => store.index('identity').getAll([syncBookId, edition]), factory)
  if (!rows.length) return { status: 'quarantined', reason: 'unknown' }
  if (rows.length !== 1) return { status: 'quarantined', reason: 'ambiguous' }
  const [row] = rows
  const copies = current.filter(copy => copy.bookId === row.bookId)
  if (copies.length > 1) return { status: 'quarantined', reason: 'ambiguous' }
  if (!copies.length || !sameEdition(copies[0].source, row.source)) {
    return { status: 'quarantined', reason: 'changed' }
  }
  return { status: 'matched', bookId: row.bookId }
}
