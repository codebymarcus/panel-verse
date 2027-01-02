import { formatOf } from '@/lib/pages/formats'
import { localSource } from '@/lib/providers/local'
import { openDb, resolveBookRecord, pruneDesktopLinks, type CatalogSource } from '@/lib/storage/db'
import type { DesktopFolder } from '@/lib/files/source'
import { desktop } from '@/lib/platform'
import type { ImportEvent } from '../types'

export type Folder = FileSystemDirectoryHandle | DesktopFolder
export type Root = { rootId: string; name: string; handle: Folder; lastSynced?: number }

export async function sameFolder(a: Folder, b: Folder) {
  if ('desktopFolder' in a) return 'desktopFolder' in b && a.desktopFolder === b.desktopFolder
  return !('desktopFolder' in b) && a.isSameEntry(b)
}

export function chooseFolder() {
  if (desktop && window.desktopComics) return window.desktopComics.chooseFolder().then(folder => {
    if (!folder) throw new DOMException('Cancelled', 'AbortError')
    return folder
  })
  const browser = window as Window & {
    showDirectoryPicker?: (options: { mode: 'read' }) => Promise<FileSystemDirectoryHandle>
  }
  if (!browser.showDirectoryPicker) throw new Error('Folder selection is unavailable. Use Import Files instead.')
  return browser.showDirectoryPicker({ mode: 'read' })
}

async function rememberRoot(handle: Folder, signal: AbortSignal) {
  async function save() {
    const db = await openDb()
    try {
      const roots = await new Promise<Root[]>((resolve, reject) => {
        const request = db.transaction('roots').objectStore('roots').getAll()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      for (const saved of roots) {
        signal.throwIfAborted()
        if (await sameFolder(handle, saved.handle)) return saved.rootId
      }
      signal.throwIfAborted()
      const rootId = crypto.randomUUID()
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('roots', 'readwrite')
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
        tx.objectStore('roots').add({ rootId, name: handle.name, handle })
      })
      return rootId
    } finally {
      db.close()
    }
  }
  return navigator.locks ? navigator.locks.request('panel-verse:roots', { signal }, save) : save()
}

function failure(path: string, reason: unknown): ImportEvent {
  return { type: 'error', path, message: reason instanceof Error ? reason.message : 'Cannot read entry.' }
}

export async function* scan(root: Folder, signal: AbortSignal): AsyncGenerator<ImportEvent> {
  try {
    yield* importFolder(root, signal)
  } finally {
    if ('desktopFolder' in root) await cleanLinks()
  }
}

export async function cleanLinks() {
  const db = await openDb()
  try { await pruneDesktopLinks(db) } finally { db.close() }
}

async function* importFolder(root: Folder, signal: AbortSignal): AsyncGenerator<ImportEvent> {
  if (signal.aborted) return
  const rootId = await rememberRoot(root, signal)

  for await (const entry of walkFolder(root, signal)) {
    if ('type' in entry) {
      yield entry
      continue
    }
    const { source, path } = entry
    try {
      const { added, bookId } = await resolveBookRecord(source, {
        importing: true, signal, location: { rootId, relativePath: path },
      })
      yield { type: added ? 'added' : 'existing', path, bookId }
    } catch (error) {
      if (signal.aborted) return
      yield failure(path, error)
    }
  }
}

export type ScannedFile = { path: string; source: CatalogSource }

export async function* walkFolder(root: Folder, signal: AbortSignal): AsyncGenerator<ScannedFile | ImportEvent> {
  if ('desktopFolder' in root) {
    const bridge = window.desktopComics
    const token = await bridge?.start(root.desktopFolder)
    if (!bridge || !token) throw Error('Cannot scan this folder. Choose Reconnect to restore access.')
    try {
      while (!signal.aborted) {
        const batch = await bridge.next(token)
        if (!batch) throw Error('Folder scan interrupted.')
        for (const entry of batch.entries) {
          if (signal.aborted) return
          const path = entry.relative || root.name
          if ('error' in entry) yield { type: 'error', path, message: entry.error }
          else yield { path, source: { desktopId: entry.desktopId, file: entry } }
        }
        if (batch.done) return
      }
    } finally { await bridge.stop(token) }
    return
  }
  async function* walk(dir: FileSystemDirectoryHandle, prefix: string): AsyncGenerator<ScannedFile | ImportEvent> {
    try {
      for await (const entry of dir.values()) {
        if (signal.aborted) return
        const path = prefix + entry.name
        if (entry.kind === 'directory') {
          yield* walk(entry, path + '/')
        } else if (formatOf(entry.name)) {
          try {
            const source = await localSource(entry, { signal })
            if (signal.aborted) return
            yield { source, path }
          } catch (error) {
            if (signal.aborted) return
            yield failure(path, error)
          }
        }
        if (signal.aborted) return
      }
    } catch (error) {
      if (!signal.aborted) yield failure(prefix || root.name, error)
    }
  }

  yield* walk(root, '')
}
