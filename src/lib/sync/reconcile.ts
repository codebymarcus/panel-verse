import { openSyncDb, resolveIdentity, type Copy } from './pairing'
import { createRecord, identityOf, parseRecord, serialize, type Change, type SyncIdentity, type SyncRecord } from './record'

// Each bookmark and the reading position have independent revision sequences.
function field(edit: Change) {
  return edit.kind === 'position' ? 'position' : edit.bookmarkId
}

function key(identity: SyncIdentity) {
  return [identity.syncBookId, identity.edition]
}

function revision(edit?: SyncRecord) {
  return edit ? edit.baseRevision + 1 : 0
}

export type Conflict = { local: SyncRecord; remote: SyncRecord }
type State = { heads: Record<string, SyncRecord>; pending: SyncRecord[] }

function sameValue(a: SyncRecord, b: SyncRecord) {
  if (a.kind === 'position') {
    return b.kind === 'position' && a.index === b.index && a.offset === b.offset && a.completed === b.completed
  }
  if (b.kind !== 'bookmark' || a.bookmarkId !== b.bookmarkId) return false
  return a.action === 'delete' ? b.action === 'delete' : b.action === 'put' && a.index === b.index
}

function conflicts(state: State): Conflict[] {
  const result: Conflict[] = []
  for (const [name, remote] of Object.entries(state.heads)) {
    const edits = state.pending.filter(edit => field(edit) === name)
    if (edits.length && edits[0].baseRevision !== revision(remote)) {
      result.push({ local: edits.at(-1)!, remote })
    }
  }
  return result
}

export class Interrupted extends Error {}

/** Test-only authority. History includes tombstones and receipts for lost acknowledgements. */
export class SimulatedStore {
  private logs = new Map<string, Map<string, string>>()

  async history(identity: SyncIdentity): Promise<string[]> {
    return [...(this.logs.get(JSON.stringify(key(identity)))?.values() ?? [])]
  }

  async append(json: string): Promise<'accepted' | 'stale'> {
    const edit = parseRecord(json)
    const scope = JSON.stringify(key(edit))
    const log = this.logs.get(scope) ?? new Map<string, string>()
    const receipt = log.get(edit.operationId)
    if (receipt) {
      if (receipt !== json) throw new Error('Operation ID reused')
      return 'accepted'
    }
    const last = [...log.values()].map(parseRecord).findLast(row => field(row) === field(edit))
    if (revision(last) !== edit.baseRevision) return 'stale'
    log.set(edit.operationId, json)
    this.logs.set(scope, log)
    return 'accepted'
  }
}

// Validate the entire response before changing any local state.
function merge(state: State, identity: SyncIdentity, history: string[]) {
  const heads: State['heads'] = {}
  const receipts = new Map<string, string>()
  for (const json of history) {
    const edit = parseRecord(json)
    if (edit.syncBookId !== identity.syncBookId || edit.edition !== identity.edition) throw new Error('Wrong edition')
    const name = field(edit)
    if (receipts.has(edit.operationId) || edit.baseRevision !== revision(heads[name])) throw new Error('Invalid history')
    receipts.set(edit.operationId, serialize(edit))
    heads[name] = edit
  }
  for (const prior of Object.values(state.heads)) {
    if (receipts.get(prior.operationId) !== serialize(prior)) throw new Error('History no longer contains the saved revision')
  }
  state.pending = state.pending.filter(edit => {
    const receipt = receipts.get(edit.operationId)
    if (receipt && receipt !== serialize(edit)) throw new Error('Operation ID reused')
    return !receipt
  })
  state.heads = heads
  // Independently reaching the same value needs no prompt or additional write.
  for (const { local, remote } of conflicts(state)) {
    if (sameValue(local, remote)) state.pending = state.pending.filter(edit => field(edit) !== field(local))
  }
}

/** One paired edition on one device. No reader hooks or network permissions. */
export function syncQueue(identity: SyncIdentity, current: () => Copy, factory = indexedDB) {
  const scope = identityOf(identity)
  const bookId = current().bookId
  const localKey = [...key(scope), bookId]

  async function paired() {
    const match = await resolveIdentity(scope, [current()], factory)
    return match.status === 'matched' && match.bookId === bookId
  }

  // A single read-modify-write transaction prevents concurrent edits from replacing each other.
  async function transaction<T>(mode: 'readonly' | 'readwrite', run: (state: State) => T) {
    const db = await openSyncDb(factory)
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction('edits', mode)
        const store = tx.objectStore('edits')
        const lookup = store.get(localKey)
        let result: T
        tx.onabort = () => reject(tx.error)
        tx.oncomplete = () => resolve(result)
        lookup.onsuccess = () => {
          try {
            const state: State = lookup.result ?? { heads: {}, pending: [] }
            result = run(state)
            if (mode === 'readwrite') store.put(state, localKey)
          } catch (error) {
            tx.abort()
            reject(error)
          }
        }
      })
    } finally { db.close() }
  }

  function snapshot() {
    return transaction('readonly', state => {
      const latest = { ...state.heads }
      for (const edit of state.pending) latest[field(edit)] = edit
      return { latest, pending: state.pending, conflicts: conflicts(state) }
    })
  }

  async function save(change: Change) {
    if (!await paired()) throw new Error('Unpaired edition')
    return transaction('readwrite', state => {
      const name = field(change)
      const previous = state.pending.findLast(edit => field(edit) === name) ?? state.heads[name]
      const edit = createRecord(scope, revision(previous), change)
      state.pending.push(edit)
      return edit
    })
  }

  async function choose(choice: Conflict, side: 'local' | 'remote') {
    if (!await paired()) throw new Error('Unpaired edition')
    return transaction('readwrite', state => {
      const conflict = conflicts(state).find(pair => pair.local.operationId === choice.local.operationId &&
        pair.remote.operationId === choice.remote.operationId)
      if (!conflict) throw new Error('Choices changed. Review again.')
      const { local, remote } = conflict
      state.pending = state.pending.filter(edit => field(edit) !== field(local))
      if (side === 'local') state.pending.push(createRecord(scope, revision(remote), local))
    })
  }

  async function reconnect(store: SimulatedStore) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        if (!await paired()) return 'quarantined'
        const history = await store.history(scope)
        if (!await paired()) return 'quarantined'
        await transaction('readwrite', state => merge(state, scope, history))
        const { pending, conflicts } = await snapshot()
        const blocked = new Set(conflicts.map(pair => field(pair.local)))
        for (const edit of pending) {
          if (blocked.has(field(edit))) continue
          if (!await paired()) return 'quarantined'
          if (await store.append(serialize(edit)) === 'stale') blocked.add(field(edit))
        }
        const updated = await store.history(scope)
        if (!await paired()) return 'quarantined'
        await transaction('readwrite', state => merge(state, scope, updated))
        const remaining = await snapshot()
        return remaining.conflicts.length ? 'conflict' : remaining.pending.length ? 'pending' : 'synced'
      } catch (error) {
        if (!(error instanceof Interrupted)) throw error
      }
    }
    return 'interrupted'
  }

  return { save, snapshot, reconnect, choose }
}
