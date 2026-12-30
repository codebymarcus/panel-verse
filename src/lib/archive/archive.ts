import type { Command, Reply } from './protocol'

export interface Archive {
  count: number
  page(index: number): Promise<Blob>
  close(): void
}

export async function openArchive(file: File, signal?: AbortSignal): Promise<Archive> {
  signal?.throwIfAborted()
  const worker = new Worker(new URL('./archive.worker.ts', import.meta.url), { type: 'module' })
  const pending = new Map<number, {
    resolve(value: number | Blob): void
    reject(error: Error): void
  }>()
  let lastId = 0
  let closed = false

  function close() {
    stop(new Error('Archive closed'))
  }

  function stop(error: Error) {
    if (closed) return
    closed = true
    signal?.removeEventListener('abort', close)
    for (const request of pending.values()) request.reject(error)
    pending.clear()
    // Termination also releases the file if a busy worker cannot process close.
    try {
      worker.postMessage({ type: 'close', id: ++lastId })
    } finally {
      worker.terminate()
    }
  }

  signal?.addEventListener('abort', close)
  worker.onerror = event => stop(new Error(event.message || 'Archive worker failed'))
  worker.onmessageerror = () => stop(new Error('Cannot read the archive worker response'))
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    const request = pending.get(data.id)
    if (!request) return
    pending.delete(data.id)
    if ('error' in data) request.reject(new Error(data.error))
    else request.resolve(data.value)
  }

  function send(command: Command): Promise<number | Blob> {
    if (closed) return Promise.reject(new Error('Archive closed'))
    return new Promise((resolve, reject) => {
      const id = ++lastId
      pending.set(id, { resolve, reject })
      try {
        worker.postMessage({ ...command, id })
      } catch (error) {
        pending.delete(id)
        reject(error)
      }
    })
  }

  try {
    const count = await send({ type: 'open', file })
    if (typeof count !== 'number') throw new Error('Missing page count')
    return {
      count,
      close,
      async page(index) {
        if (!Number.isInteger(index) || index < 0 || index >= count) {
          throw new RangeError('Page outside archive')
        }
        const blob = await send({ type: 'page', index })
        if (typeof blob === 'number') throw new Error('Missing page data')
        return blob
      },
    }
  } catch (error) {
    close()
    throw error
  }
}
