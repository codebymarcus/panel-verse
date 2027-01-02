import { canRead, type Source } from '@/lib/files/source'
import { pick } from '@/lib/providers/local'
import { libraryBooks } from './import'
import { emptySummary, listRoots, rescan, type SyncSummary } from './rescan'
import { chooseFolder, cleanLinks, sameFolder, type Root } from './scan'

// Keep picker calls on the click path. The reader persists the link only after opening the archive.
export async function reconnect(bookId: string): Promise<Source | null> {
  const source = await pick()
  if (!source) return null
  const books = await libraryBooks()
  const book = books.find(item => item.bookId === bookId)
  if (!book) throw Error('This comic is no longer in the library.')
  const same = source.desktopId ? source.desktopId === book.desktopId :
    source.handle && book.handle && await source.handle.isSameEntry(book.handle).catch(() => false)
  if (source.desktopId && books.some(other => other.bookId !== bookId && other.desktopId === source.desktopId)) {
    throw Error('That file is already linked to another comic. Choose the original comic.')
  }
  if (!same && source.handle) {
    for (const other of books) {
      if (other.bookId !== bookId && other.handle && await source.handle.isSameEntry(other.handle).catch(() => false)) {
        throw Error('That file is already linked to another comic. Choose the original comic.')
      }
    }
  }
  if ((!same || source.file.size !== book.size || source.file.lastModified !== book.lastModified) &&
      !window.confirm(`Link “${source.file.name}” to “${book.relativePath ?? book.name}” and keep its reading progress?`)) {
    if (source.desktopId) await cleanLinks()
    return null
  }
  return { ...source, linkedBookId: bookId, relocated: !same }
}

export async function reconnectFolder(root: Root, signal: AbortSignal, progress?: (path: string) => void): Promise<SyncSummary> {
  const cancelled = { ...emptySummary(), cancelled: true }
  let pendingFolder = false
  try {
    const handle = await chooseFolder()
    pendingFolder = 'desktopFolder' in handle
    if (signal.aborted) return cancelled
    if (!('desktopFolder' in handle) && !await canRead(handle)) throw Error('Read access was denied. Your folder link is unchanged.')
    const same = await sameFolder(handle, root.handle).catch(() => false)
    if (!same) {
      for (const other of await listRoots()) {
        if (other.rootId !== root.rootId && await sameFolder(handle, other.handle).catch(() => false)) {
          throw Error('This folder is already linked. Choose the original folder.')
        }
      }
      if (signal.aborted || !window.confirm(
        `Reconnect “${root.name}” to “${handle.name}”? Comics with matching paths, sizes and modification dates will keep their reading history.`
      )) return cancelled
    }
    pendingFolder = false
    return await rescan(root.rootId, signal, { handle, progress, reconnect: true })
  } catch (error) {
    if (signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) return cancelled
    return { ...emptySummary(), failed: 1, errors: [error instanceof Error ? error.message : 'Cannot reconnect this folder.'] }
  } finally {
    if (pendingFolder) await cleanLinks()
  }
}
