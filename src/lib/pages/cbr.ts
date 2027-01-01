import { openWorkerSource } from './worker-source'

export async function openCbr(file: File, signal?: AbortSignal) {
  signal?.throwIfAborted()
  if (file.size > 256 * 1024 ** 2) throw new Error('Choose a smaller CBR within the 256 MiB limit.')
  return openWorkerSource(file, () =>
    new Worker(new URL('./cbr.worker.ts', import.meta.url), { type: 'module' }), signal)
}
