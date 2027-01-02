import type { PageSource } from '@/lib/pages/source'
import { reduceThumbnail } from '@/lib/images/thumbnail'

type Waiting = {
  resolve: (blob: Blob | null) => void
  reject: (error: unknown) => void
}
type NeighborReady = (index: number, blob: Blob) => void
type Preview = {
  index: number
  signal: AbortSignal
  finish(result: Blob | null): void
}

export function createPageCache(pageSource: Pick<PageSource, 'count' | 'page'>, budget = 32 * 1024 * 1024, onCover?: (blob: Blob) => void) {
  const pages = new Map<number, Blob>()
  const running = new Set<number>()
  let visible: number[] = []
  const waiting = new Map<number, Waiting>()
  let neighbors: number[] = []
  let preload: number[] = []
  let neighborReady: NeighborReady | undefined
  let closed = false
  const previews = new Set<Preview>()
  let activePreview: Preview | undefined

  function bytes() {
    let total = 0
    for (const page of pages.values()) total += page.size
    return total
  }

  function schedule() {
    if (closed || running.size >= 2) return
    if (waiting.size) {
      for (const index of waiting.keys()) {
        if (running.size >= 2) break
        if (!running.has(index)) void extract(index)
      }
      return
    }
    // Reserve a slot for an unexpected jump. Never queue background work behind a slow read.
    if (running.size) return
    while (preload.length && bytes() < budget && visible.every(index => pages.has(index))) {
      const index = preload.shift()!
      if (index >= 0 && index < pageSource.count && !pages.has(index)) {
        void extract(index)
        return
      }
    }
    const next = previews.values().next().value
    if (next && !activePreview) void renderPreview(next)
  }

  // One preview at a time, leaving the second extraction slot free for a jump.
  async function renderPreview(job: Preview) {
    previews.delete(job)
    activePreview = job
    try {
      const blob = pages.get(job.index) ?? await extract(job.index)
      if (!closed && !job.signal.aborted && blob) {
        const result = await reduceThumbnail(blob, job.signal)
        job.finish(closed || job.signal.aborted ? null : result)
      } else job.finish(null)
    } catch {
      // Leave the numbered jump button usable even when a preview cannot decode.
      job.finish(null)
    } finally {
      activePreview = undefined
      schedule()
    }
  }

  function thumbnail(index: number, signal: AbortSignal): Promise<Blob | null> {
    if (closed || signal.aborted) return Promise.resolve(null)
    return new Promise(resolve => {
      const cancel = () => job.finish(null)
      const job: Preview = {
        index, signal,
        finish(result) {
          signal.removeEventListener('abort', cancel)
          previews.delete(job)
          resolve(result)
        },
      }
      signal.addEventListener('abort', cancel, { once: true })
      previews.add(job)
      schedule()
    })
  }

  async function extract(index: number) {
    running.add(index)
    try {
      const blob = await pageSource.page(index)
      if (!closed && index === 0 && onCover) {
        onCover(blob)
        onCover = undefined
      }
      if (closed) return
      if (visible.includes(index)) {
        pages.set(index, blob)
        waiting.get(index)?.resolve(blob)
      } else if (neighbors.includes(index) && bytes() + blob.size <= budget) {
        pages.set(index, blob)
        neighborReady?.(index, blob)
      }
      return blob
    } catch (error) {
      // Failed speculative reads are retried when explicitly requested.
      waiting.get(index)?.reject(error)
    } finally {
      waiting.delete(index)
      running.delete(index)
      schedule()
    }
  }

  function cancelWaiting() {
    for (const request of waiting.values()) request.resolve(null)
    waiting.clear()
  }

  function showPages(indices: number[], onNeighbor?: NeighborReady): Promise<Blob | null>[] {
    if (closed) return indices.map(() => Promise.resolve(null))
    cancelWaiting()
    visible = indices
    neighborReady = onNeighbor
    neighbors = [Math.max(...indices) + 1, Math.min(...indices) - 1]
    preload = [...neighbors]
    for (const key of pages.keys()) {
      if (!visible.includes(key) && !neighbors.includes(key)) pages.delete(key)
    }
    for (const index of neighbors) {
      const blob = pages.get(index)
      if (blob) onNeighbor?.(index, blob)
    }
    const requests = indices.map(index => {
      const cached = pages.get(index)
      if (cached) return Promise.resolve(cached)
      return new Promise<Blob | null>((resolve, reject) => waiting.set(index, { resolve, reject }))
    })
    schedule()
    return requests
  }

  function show(index: number) {
    return showPages([index])[0]
  }

  function close() {
    closed = true
    neighborReady = undefined
    activePreview?.finish(null)
    for (const job of previews) job.finish(null)
    cancelWaiting()
    pages.clear()
  }

  return { show, showPages, thumbnail, close, get size() { return pages.size } }
}
