import { openPageSource } from '../pages/source'
import { openDb } from '../storage/db'
import { fileMetadata } from '../files/source'
import type { DriveEntry } from './google-drive'

type Target = DriveEntry & { account: string; selection: string }
declare global {
  interface Window {
    drivePull(target: Target | string): Promise<{
      token: string; bytes?: Uint8Array<ArrayBuffer>; done: boolean; error?: string; expired?: boolean
    }>
  }
}

export function editionId(account: string, row: DriveEntry) {
  return 'drive:' + account + ':' + row.item + ':' + row.revision
}

export async function receive(target: Target, free: number, signal: AbortSignal, progress: (size: number) => void) {
  if (target.size > 256 * 1048576) throw Error('Drive transfers are limited to 256 MiB per comic.')
  if (target.size > free) throw Error('Not enough local space. Free space and retry.')
  if (!target.revision) throw Error('Missing revision. Refresh Drive and retry.')
  // Chromium owns temporary Blob storage. Nothing is committed until validation succeeds.
  const parts: Blob[] = []
  let size = 0
  let next: Target | string = target
  while (true) {
    signal.throwIfAborted()
    const result = await window.drivePull(next)
    signal.throwIfAborted()
    if (result.error) throw Error(result.error, { cause: result.expired ? 'expired' : undefined })
    if (result.done) break
    if (!result.bytes?.length || size + result.bytes.length > target.size) throw Error('Invalid transfer.')
    parts.push(new Blob([result.bytes]))
    size += result.bytes.length
    progress(size)
    next = result.token
  }
  if (size !== target.size) throw Error('Incomplete transfer. Retry.')
  return new File(parts, target.name, { lastModified: 0 })
}

export async function saveCopy(edition: string, file: File, signal: AbortSignal) {
  const pages = await openPageSource(file, signal)
  try {
    const bitmap = await createImageBitmap(await pages.page(0))
    bitmap.close()
  } finally { pages.close() }
  signal.throwIfAborted()
  await changeCopy(edition, file, signal)
}

export async function changeCopy(edition: string, file?: File, signal?: AbortSignal) {
  await navigator.locks.request('panel-verse:books', { signal }, async () => {
    const db = await openDb()
    try {
      signal?.throwIfAborted()
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['books', 'downloads', 'covers'], 'readwrite')
        const abort = () => { try { tx.abort() } catch { /* Already committed. */ } }
        signal?.addEventListener('abort', abort, { once: true })
        tx.onabort = () => { signal?.removeEventListener('abort', abort); reject(tx.error ?? signal?.reason) }
        tx.oncomplete = () => { signal?.removeEventListener('abort', abort); resolve() }
        const books = tx.objectStore('books')
        const copies = tx.objectStore('downloads')
        const request = books.get(edition)
        request.onsuccess = () => {
          const previous = request.result
          if (file && !previous?.offline) {
            copies.add(file, edition)
            books.put({ createdAt: Date.now(), ...previous, ...fileMetadata(file), title: undefined, bookId: edition,
              edition, offline: true, importedAt: Date.now(), availability: 'available' })
          } else if (!file && previous?.offline) {
            copies.delete(edition)
            tx.objectStore('covers').delete(edition)
            books.put({ ...previous, offline: false, importedAt: undefined, name: '', title: undefined })
          }
        }
      })
    } finally { db.close() }
  })
}
