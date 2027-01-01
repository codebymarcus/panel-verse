import { formatOf } from '@/lib/pages/formats'
import { selectedSource } from '@/lib/files/source'
import { openDb, resolveBookRecord } from '@/lib/storage/db'
import type { ImportEvent } from '../types'

export type Root = { rootId: string; name: string; handle: FileSystemDirectoryHandle; lastSynced?: number }

export function chooseFolder() {
  const browser = window as Window & {
    showDirectoryPicker?: (options: { mode: 'read' }) => Promise<FileSystemDirectoryHandle>
  }
  if (!browser.showDirectoryPicker) throw new Error('Folder selection is unavailable. Use Import Files instead.')
  return browser.showDirectoryPicker({ mode: 'read' })
}

async function rememberRoot(handle: FileSystemDirectoryHandle, signal: AbortSignal) {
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
        if (await handle.isSameEntry(saved.handle)) return saved.rootId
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

export async function* scan(root: FileSystemDirectoryHandle, signal: AbortSignal): AsyncGenerator<ImportEvent> {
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

export type ScannedFile = { path: string; source: Awaited<ReturnType<typeof selectedSource>> }

export async function* walkFolder(root: FileSystemDirectoryHandle, signal: AbortSignal) {
  async function* walk(dir: FileSystemDirectoryHandle, prefix: string): AsyncGenerator<ScannedFile | ImportEvent> {
    try {
      for await (const entry of dir.values()) {
        if (signal.aborted) return
        const path = prefix + entry.name
        if (entry.kind === 'directory') {
          yield* walk(entry, path + '/')
        } else if (formatOf(entry.name)) {
          try {
            const source = await selectedSource(entry)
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
