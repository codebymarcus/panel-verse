/** IDs are opaque. Names, paths and revisions never identify an item. */
export type Account = Readonly<{ provider: string; account: string }>
export type SourceRef = Account & Readonly<{ item: string }>
export type Edition = SourceRef & Readonly<{ revision: string }>
export type Metadata = Edition & Readonly<{ name: string; size: number; lastModified: number }>

export function sameSource(a: SourceRef, b: SourceRef) {
  return a.provider === b.provider && a.account === b.account && a.item === b.item
}

/** Structural subset of AbortSignal. Abort the old request when replacing it. */
export interface Cancellation {
  readonly aborted: boolean
  addEventListener(type: 'abort', listener: () => void): void
  removeEventListener(type: 'abort', listener: () => void): void
}

type Page<T> = { entries: readonly T[]; next?: string }
type Change = { updated: Metadata } | { removed: SourceRef }
export type ByteRange = { start: number; endExclusive: number }

/** Read-only. Adapters validate scope and revision, honor cancellation and map vendor errors. */
export interface StorageProvider<T> {
  metadata(ref: SourceRef, signal: Cancellation): Promise<Metadata>
  read(edition: Edition, signal: Cancellation): Promise<T>
  list?(parent: SourceRef, cursor: string | undefined, signal: Cancellation): Promise<Page<Metadata>>
  changes?(account: Account, cursor: string | undefined, signal: Cancellation): Promise<Page<Change> & { checkpoint: string }>
  reconnect?(account: Account, signal: Cancellation): Promise<void>
  stream?(edition: Edition, signal: Cancellation): AsyncIterable<Uint8Array>
  range?(edition: Edition, range: ByteRange, signal: Cancellation): Promise<Uint8Array>
}

const optional = ['list', 'changes', 'reconnect', 'stream', 'range'] as const
export function capabilities<T>(provider: StorageProvider<T>) {
  return optional.filter(key => typeof provider[key] === 'function')
}

const recovery = {
  missing: 'Locate the comic again.',
  denied: 'Check access to this comic.',
  offline: 'Retry when online.',
  changed: 'Refresh the comic before opening it.',
  cancelled: 'Read cancelled.',
  failed: 'Retry the read.',
}

export class ProviderError extends Error {
  constructor(readonly code: keyof typeof recovery, cause?: unknown) {
    super(recovery[code], { cause })
  }
}

export function checkActive(signal: Cancellation) {
  if (signal.aborted) throw new ProviderError('cancelled')
}

export async function request<T>(signal: Cancellation, operation: () => Promise<T>): Promise<T> {
  checkActive(signal)
  try {
    const result = await operation()
    checkActive(signal)
    return result
  } catch (error) {
    checkActive(signal)
    if (error instanceof ProviderError) throw error
    const name = error && typeof error === 'object' && 'name' in error ? error.name : undefined
    switch (name) {
      case 'AbortError': throw new ProviderError('cancelled', error)
      case 'NotFoundError': throw new ProviderError('missing', error)
      case 'NotAllowedError': throw new ProviderError('denied', error)
      default: throw new ProviderError('failed', error)
    }
  }
}
