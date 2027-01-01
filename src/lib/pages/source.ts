import { openArchive } from '../archive/archive'
import { openCbr } from './cbr'
import { formatOf } from './formats'

/** One open comic. Page indices are zero-based and images are loaded on demand. */
export interface PageSource {
  readonly count: number
  page(index: number): Promise<Blob>
  /** Reject pending reads and release resources. Safe to call repeatedly. */
  close(): void
}

export async function openPageSource(file: File, signal?: AbortSignal): Promise<PageSource> {
  signal?.throwIfAborted()
  // Internal adapter only until library import supports CBR.
  if (/\.cbr$/i.test(file.name)) return openCbr(file, signal)
  switch (formatOf(file.name)) {
    case 'cbz': return openArchive(file, signal)
    case undefined: throw new Error('Unsupported file format. Choose a CBZ file.')
  }
}
