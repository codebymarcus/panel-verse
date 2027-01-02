import { openWorkerSource } from '../pages/worker-source'

export function openArchive(file: File, signal?: AbortSignal) {
  return openWorkerSource(file, () =>
    new Worker(new URL('./archive.worker.ts', import.meta.url), { type: 'module' }), signal)
}
