import { openPageSource } from '@/lib/pages/source'
import { desktopSource } from '@/lib/files/source'
import { localSource } from '@/lib/providers/local'
import { reduceThumbnail } from '@/lib/images/thumbnail'
import type { Book } from '@/lib/storage/catalog'
import { offlineFile, openDb } from '@/lib/storage/db'

type Revision = Pick<Book, 'name' | 'size' | 'lastModified'>
type Cover = { bookId: string; revision: string; blob: Blob }

function revision(file: Revision) {
  return JSON.stringify([file.name, file.size, file.lastModified])
}

async function cached(bookId: string): Promise<Cover | undefined> {
  const db = await openDb()
  try {
    return await new Promise<Cover | undefined>((resolve, reject) => {
      const request = db.transaction('covers').objectStore('covers').get(bookId)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

async function save(cover: Cover) {
  const db = await openDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['books', 'covers'], 'readwrite')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
      const book = tx.objectStore('books').getKey(cover.bookId)
      book.onsuccess = () => {
        if (book.result !== undefined) tx.objectStore('covers').put(cover)
      }
    })
  } finally {
    db.close()
  }
}

type Viewer = () => boolean
type Job = { bookId: string; controller: AbortController; result: Promise<Blob | null>; viewers: Set<Viewer> }
const jobs = new Map<string, Job>()

export function cancelCovers(bookId: string) {
  for (const [key, job] of jobs) {
    if (job.bookId !== bookId) continue
    jobs.delete(key)
    job.controller.abort()
  }
}

export async function getCover(book: Book, signal: AbortSignal, selected?: File, visible?: Viewer): Promise<Blob | null> {
  if (signal.aborted) return null
  // A manually selected file can be readable even when the stored handle isn't.
  const key = JSON.stringify([book.bookId, revision(selected ?? book), !!selected])
  let job = jobs.get(key)
  if (!job) {
    const controller = new AbortController()
    const viewers = new Set<Viewer>()
    const result = loadCover(book, controller.signal, viewers, selected)
    job = { bookId: book.bookId, controller, result, viewers }
    jobs.set(key, job)
  }
  const viewer = () => visible?.() ?? true
  job.viewers.add(viewer)
  const release = () => {
    job.viewers.delete(viewer)
    if (!job.viewers.size) {
      if (jobs.get(key) === job) jobs.delete(key)
      job.controller.abort()
    }
  }
  signal.addEventListener('abort', release, { once: true })
  try {
    const blob = await job.result
    return signal.aborted || job.controller.signal.aborted ? null : blob
  } finally {
    signal.removeEventListener('abort', release)
    if (!signal.aborted) release()
  }
}

async function loadCover(book: Book, signal: AbortSignal, viewers: Set<Viewer>, selected?: File): Promise<Blob | null> {
  try {
    const saved = await cached(book.bookId)
    signal.throwIfAborted()
    if (saved?.revision === revision(selected ?? book)) return saved.blob
    if (!selected && book.availability === 'missing') return null
    let file = selected
    if (!file && book.offline) file = await offlineFile(book.bookId)
    if (!file && book.desktopId) file = (await desktopSource(book.desktopId, book, signal)).file
    if (!file) {
      if (!book.handle) return null
      file = (await localSource(book.handle, { access: 'automatic', bookId: book.bookId, signal })).file
    }
    signal.throwIfAborted()
    // Scrolling can outrun IntersectionObserver during an asynchronous file read.
    if (![...viewers].some(visible => visible())) return null
    const pageSource = await openPageSource(file, signal)
    try {
      const first = await pageSource.page(0)
      signal.throwIfAborted()
      const blob = await reduceThumbnail(first, signal, 320, 512)
      if (!blob || signal.aborted) return null
      await save({ bookId: book.bookId, revision: revision(file), blob }).catch(() => {})
      return blob
    } finally {
      pageSource.close()
    }
  } catch {
    // Missing access or invalid artwork should never prevent opening another book.
    return null
  }
}
