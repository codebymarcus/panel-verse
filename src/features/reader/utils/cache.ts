import type { Archive } from '@/lib/archive/archive'

type Waiting = {
  resolve: (blob: Blob | null) => void
  reject: (error: unknown) => void
}
type NeighborReady = (index: number, blob: Blob) => void

export function createPageCache(archive: Pick<Archive, 'count' | 'page'>, budget = 32 * 1024 * 1024) {
  const pages = new Map<number, Blob>()
  const running = new Set<number>()
  let visible: number[] = []
  const waiting = new Map<number, Waiting>()
  let neighbors: number[] = []
  let preload: number[] = []
  let neighborReady: NeighborReady | undefined
  let closed = false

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
    if (running.size || !visible.every(index => pages.has(index)) || bytes() >= budget) return
    while (preload.length) {
      const index = preload.shift()!
      if (index >= 0 && index < archive.count && !pages.has(index)) {
        void extract(index)
        return
      }
    }
  }

  async function extract(index: number) {
    running.add(index)
    try {
      const blob = await archive.page(index)
      if (closed) return
      if (visible.includes(index)) {
        pages.set(index, blob)
        waiting.get(index)?.resolve(blob)
      } else if (neighbors.includes(index) && bytes() + blob.size <= budget) {
        pages.set(index, blob)
        neighborReady?.(index, blob)
      }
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
    cancelWaiting()
    pages.clear()
  }

  return { show, showPages, close, get size() { return pages.size } }
}
