import { comicTitle, formatOf } from '@/lib/pages/formats'
import { fileMetadata } from '@/lib/files/source'
import { openDb } from '@/lib/storage/db'
import { readBooks, type Book } from '@/lib/storage/catalog'
import { cleanLinks, walkFolder, type Folder, type Root, type ScannedFile } from './scan'

export type SyncSummary = {
  added: number; updated: number; unchanged: number; missing: number
  failed: number; cancelled: boolean; errors: string[]
}

export function emptySummary(): SyncSummary {
  return { added: 0, updated: 0, unchanged: 0, missing: 0, failed: 0, cancelled: false, errors: [] }
}

export async function listRoots(): Promise<Root[]> {
  const db = await openDb()
  try {
    return await new Promise<Root[]>((resolve, reject) => {
      const request = db.transaction('roots').objectStore('roots').getAll()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

type Options = {
  handle?: Folder
  reconnect?: boolean
  automatic?: boolean
  progress?(path: string): void
}

type ReadableDirectory = FileSystemDirectoryHandle & {
  queryPermission?(options: { mode: 'read' }): Promise<PermissionState>
  requestPermission?(options: { mode: 'read' }): Promise<PermissionState>
}

async function ensureAccess(handle: ReadableDirectory, automatic: boolean) {
  if (!handle.queryPermission) return
  const options = { mode: 'read' } as const
  let state = await handle.queryPermission(options)
  if (state === 'prompt' && !automatic && handle.requestPermission) state = await handle.requestPermission(options)
  if (state !== 'granted') throw Error('Access needed. Choose Reconnect and select the original folder.')
}

function commit(db: IDBDatabase, root: Root, changes: Book[], invalidate: Set<string>, complete: boolean) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['books', 'covers', 'roots'], 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    for (const book of changes) tx.objectStore('books').put(book)
    for (const id of invalidate) tx.objectStore('covers').delete(id)
    if (complete) tx.objectStore('roots').put({ ...root, lastSynced: Date.now() })
  })
}

async function reconcile(db: IDBDatabase, root: Root, files: ScannedFile[], result: SyncSummary,
  signal: AbortSignal, automatic: boolean, reconnect: boolean) {
  const books = await readBooks(db)
  const own = books.filter(book => book.rootId === root.rootId)
  const paths = new Set(files.map(file => file.path))
  const byPath = new Map(own.map(book => [book.relativePath, book]))
  const absent = own.filter(book => !paths.has(book.relativePath!))
  const others = books.filter(book => book.rootId !== root.rootId)
  const seen = new Set<string>()
  const changes: Book[] = []
  const invalidate = new Set<string>()
  const complete = !result.failed

  for (const { source, path } of files) {
    signal.throwIfAborted()
    const { file, handle } = source
    let book = byPath.get(path)
    let uncertain = false
    if (book) {
      const same = source.desktopId ? source.desktopId === book.desktopId :
        handle && book.handle && await handle.isSameEntry(book.handle).catch(() => false)
      const confirmedPath = reconnect && file.lastModified === book.lastModified
      uncertain = (!same && !confirmedPath) || file.size !== book.size
    } else {
      // A file imported individually or through another folder can already have an ID.
      for (const candidate of [...absent, ...others]) {
        if (seen.has(candidate.bookId)) continue
        if (source.desktopId ? candidate.desktopId === source.desktopId :
          handle && candidate.handle && await handle.isSameEntry(candidate.handle).catch(() => false)) {
          book = candidate
          break
        }
      }
      if (!book && complete) {
        const possible = absent.filter(b => !seen.has(b.bookId) &&
          formatOf(b.name) === formatOf(file.name) && b.size === file.size && b.lastModified === file.lastModified)
        if (possible.length === 1) {
          book = possible[0]
          uncertain = true
        }
      }
    }
    if (book && uncertain) {
      if (automatic) {
        result.failed++
        result.errors.push(path + ' — Run Sync Folder to confirm a possible replacement.')
        continue
      }
      const question = path === book.relativePath
        ? `“${path}” has changed. Is it still the same comic?`
        : `Is “${path}” the same comic as “${book.relativePath}”?`
      if (!window.confirm(question + ' Choose OK to keep its history and bookmarks or Cancel to leave the saved comic untouched.')) {
        result.failed++
        result.errors.push(path + ' — Link skipped. History preserved.')
        continue
      }
    }
    const id = book?.bookId ?? crypto.randomUUID()
    seen.add(id)
    const changed = !book || (reconnect && book.rootId === root.rootId) || book.size !== file.size || book.lastModified !== file.lastModified ||
      book.name !== file.name || uncertain
    if (book && !changed && book.importedAt !== undefined && book.availability !== 'missing' &&
        (book.rootId !== root.rootId || book.relativePath === path)) {
      result.unchanged++
      continue
    }
    const next: Book = {
      ...book, ...fileMetadata(file), bookId: id, handle, desktopId: source.desktopId, rootId: root.rootId, relativePath: path,
      importedAt: book?.importedAt ?? Date.now(), createdAt: book?.createdAt ?? Date.now(), availability: 'available',
    }
    if (changed && book) {
      if (book.title === comicTitle(book.name)) delete next.title
      delete next.pageCount
      invalidate.add(id)
    }
    changes.push(next)
    if (book?.importedAt === undefined) result.added++
    else result.updated++
  }
  if (reconnect && result.failed) {
    return { ...emptySummary(), failed: result.failed, errors: result.errors }
  }
  if (reconnect && own.length && !own.some(book => seen.has(book.bookId))) {
    throw Error('No saved comics matched. Select the original folder. Your links are unchanged.')
  }
  if (!result.failed) {
    for (const book of own) {
      if (seen.has(book.bookId)) continue
      result.missing++
      if (book.availability !== 'missing') changes.push({ ...book, availability: 'missing' })
    }
  }
  signal.throwIfAborted()
  await commit(db, root, changes, invalidate, !result.failed)
  return result
}

export async function rescan(rootId: string, signal: AbortSignal, options: Options = {}): Promise<SyncSummary> {
  const result = emptySummary()
  const automatic = !!options.automatic
  try {
    const root = (await listRoots()).find(item => item.rootId === rootId)
    if (!root) throw Error('Folder is no longer linked.')
    const handle = options.handle ?? root.handle
    signal.throwIfAborted()
    if (!('desktopFolder' in handle)) await ensureAccess(handle, automatic)
    const files: ScannedFile[] = []
    for await (const entry of walkFolder(handle, signal)) {
      options.progress?.(entry.path)
      if ('type' in entry) {
        if (entry.type === 'error') {
          result.failed++
          result.errors.push(entry.path + ' — ' + entry.message)
        }
      } else files.push(entry)
    }
    signal.throwIfAborted()
    if (options.reconnect && result.failed) return result
    const apply = async () => {
      if (!(await listRoots()).some(item => item.rootId === rootId)) throw Error('Folder was unlinked during sync.')
      const db = await openDb()
      try {
        const target = options.reconnect ? { ...root, name: handle.name, handle } : root
        return await reconcile(db, target, files, result, signal, automatic, !!options.reconnect)
      } finally {
        db.close()
      }
    }
    return navigator.locks ? await navigator.locks.request('panel-verse:books', { signal }, apply) : await apply()
  } catch (reason) {
    if (signal.aborted) return { ...emptySummary(), cancelled: true }
    return { ...emptySummary(), failed: 1, errors: [reason instanceof Error ? reason.message : 'Sync failed.'] }
  } finally {
    if (globalThis.window?.desktopComics) await cleanLinks()
  }
}
