import type { Archive } from '@/lib/archive/archive'

type Waiting = {
  resolve: (blob: Blob | null) => void
  reject: (error: unknown) => void
}

export function createPageCache(archive: Pick<Archive, 'count' | 'page'>, budget = 32 * 1024 * 1024) {
  const pages = new Map<number, Blob>()
  const running = new Set<number>()
  let current = -1
  let waiting: Waiting | undefined
  let neighbors: number[] = []
  let closed = false

  function bytes() {
    let total = 0
    for (const page of pages.values()) total += page.size
    return total
  }

  function schedule() {
    if (closed || running.size >= 2) return
    if (waiting) {
      if (!running.has(current)) void extract(current)
      return
    }
    // Reserve a slot for an unexpected jump. Never queue background work behind a slow read.
    if (running.size || !pages.has(current) || bytes() >= budget) return
    while (neighbors.length) {
      const index = neighbors.shift()!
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
      if (index === current) {
        pages.set(index, blob)
        waiting?.resolve(blob)
        waiting = undefined
      } else if (Math.abs(index - current) === 1 && bytes() + blob.size <= budget) {
        pages.set(index, blob)
      }
    } catch (error) {
      // Failed speculative reads are retried when explicitly requested.
      if (index === current) {
        waiting?.reject(error)
        waiting = undefined
      }
    } finally {
      running.delete(index)
      schedule()
    }
  }

  function show(index: number): Promise<Blob | null> {
    if (closed) return Promise.resolve(null)
    waiting?.resolve(null)
    waiting = undefined
    current = index
    for (const key of pages.keys()) {
      if (Math.abs(key - index) > 1) pages.delete(key)
    }
    neighbors = [index + 1, index - 1]
    const cached = pages.get(index)
    if (cached) {
      schedule()
      return Promise.resolve(cached)
    }
    return new Promise((resolve, reject) => {
      waiting = { resolve, reject }
      schedule()
    })
  }

  function close() {
    closed = true
    waiting?.resolve(null)
    waiting = undefined
    pages.clear()
  }

  return { show, close, get size() { return pages.size } }
}
