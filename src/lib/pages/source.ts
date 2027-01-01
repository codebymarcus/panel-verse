import { openArchive } from '../archive/archive'

/** One open comic. Page indices are zero-based and images are loaded on demand. */
export interface PageSource {
  readonly count: number
  page(index: number): Promise<Blob>
  /** Reject pending reads and release resources. Safe to call repeatedly. */
  close(): void
}

export function openPageSource(file: File, signal?: AbortSignal): Promise<PageSource> {
  return openArchive(file, signal)
}
