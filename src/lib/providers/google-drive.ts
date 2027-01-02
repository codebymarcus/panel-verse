export type DriveEntry = {
  item: string; name: string; path: string; revision: string | null; size: number
}
type Preview = { folders: string[]; entries: DriveEntry[]; incomplete: boolean }
export type DriveStatus = {
  fullScan?: boolean; configured: boolean; canRemember: boolean; name: string; count: number
  remembered: boolean; expired: boolean; message: string
  account?: string; selection?: string; preview?: Preview; cached?: boolean
}
export type DriveAction = 'status' | 'scan' | 'connect' | 'setup' | 'check' | 'disconnect' | 'cancel' | 'refresh'
declare global {
  interface Window {
    driveThumbnail(target: { account: string; selection: string; item: string; revision: string | null }):
      Promise<{ type: string; bytes: Uint8Array<ArrayBuffer> } | null>
    driveAccount(action: DriveAction, option?: boolean): Promise<DriveStatus>
  }
}

// This index is disposable. Reading history and local library records live elsewhere.
async function openIndex() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('panel-verse-drive', 2)
    request.onupgradeneeded = event => {
      request.result.createObjectStore('art')
      if (event.oldVersion >= 1) return
      request.result.createObjectStore('entries', { keyPath: ['account', 'item'] })
      request.result.createObjectStore('selection')
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}

export async function updateIndex(status: DriveStatus): Promise<DriveStatus> {
  const { account, selection, preview } = status
  const db = await openIndex()
  try {
    return await new Promise<DriveStatus>((resolve, reject) => {
      const tx = db.transaction(['entries', 'selection', 'art'], 'readwrite')
      const entries = tx.objectStore('entries')
      const saved = tx.objectStore('selection')
      let result = status
      tx.onabort = () => reject(tx.error)
      tx.oncomplete = () => resolve(result)
      const current = saved.get('active')
      current.onsuccess = () => {
        const same = account && selection && status.remembered &&
          current.result?.account === account && current.result?.selection === selection
        const art = tx.objectStore('art')
        if (!same) art.clear()
        else if (preview && !preview.incomplete) {
          const keys = new Set(preview.entries.map(row => JSON.stringify([row.item, row.revision])))
          const existing = art.getAllKeys()
          existing.onsuccess = () => {
            for (const key of existing.result) if (!keys.has(String(key))) art.delete(key)
          }
        }
        // Never replace a complete snapshot with a partial scan, or reuse
        // cached entries after a switch, a new selection or a disconnect.
        if (!same || (preview && !preview.incomplete)) {
          entries.clear()
          saved.clear()
        }
        if (!account || !selection || !status.remembered || preview?.incomplete) return
        if (preview) {
          saved.put({ account, selection, folders: preview.folders }, 'active')
          for (const row of preview.entries) entries.put({ ...row, account })
        } else if (same) {
          const rows = entries.getAll()
          rows.onsuccess = () => {
            result = { ...status, cached: true, preview: {
              folders: current.result.folders, incomplete: false,
              entries: rows.result.filter(row => row.account === account)
                .map(({ item, path, name, size, revision }) => ({ item, path, name, size, revision })),
            } }
          }
        }
      }
    })
  } finally { db.close() }
}

// Check the selection inside the transaction so a late thumbnail cannot outlive disconnect.
export async function driveArt(status: DriveStatus, row: DriveEntry, blob?: Blob) {
  if (!status.remembered || !status.account || !status.selection) return
  const db = await openIndex()
  try {
    return await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db.transaction(['selection', 'art', 'entries'], blob ? 'readwrite' : 'readonly')
      const active = tx.objectStore('selection').get('active')
      const entry = tx.objectStore('entries').get([status.account!, row.item])
      let result: Blob | undefined
      tx.onabort = () => reject(tx.error)
      tx.oncomplete = () => resolve(result)
      entry.onsuccess = () => {
        if (active.result?.selection !== status.selection || active.result?.account !== status.account ||
            !entry.result || entry.result.revision !== row.revision) return
        const art = tx.objectStore('art')
        const key = JSON.stringify([row.item, row.revision])
        if (blob) art.put(blob, key)
        else {
          const read = art.get(key)
          read.onsuccess = () => { result = read.result }
        }
      }
    })
  } finally { db.close() }
}

// The Electron main process owns grants and file IDs.
export class GoogleDriveProvider {
  private listeners = new Set<() => void>()
  private value?: DriveStatus
  private generation = 0
  transfer?: AbortController
  art = new Map<string, Blob>()
  snapshot = () => this.value
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  async run(action: DriveAction, option = false) {
    if (action === 'disconnect' || action === 'connect') this.transfer?.abort()
    const generation = ++this.generation
    const value = await window.driveAccount(action, option)
    if (generation !== this.generation) return
    const indexed = await updateIndex(value).catch(() => ({ ...value, message: 'Drive index unavailable. Check local storage.' }))
    if (generation !== this.generation) return
    if (indexed.account !== this.value?.account || indexed.selection !== this.value?.selection) this.art.clear()
    this.value = indexed
    for (const notify of this.listeners) notify()
  }
}
