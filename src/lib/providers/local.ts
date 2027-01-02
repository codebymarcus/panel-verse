import { canRead, fileMetadata, fromDrop, pick as pickFile, reopen, selectedSource, type Source } from '../files/source'
import { ProviderError, sameSource, type StorageProvider } from './contract'
import { readFile } from './file'
import { desktop } from '../platform'

type LocalInput = Source | File | FileSystemFileHandle
type Options = { bookId?: string; signal?: AbortSignal; access?: 'automatic' | 'interactive' }

async function acquire(input: LocalInput, access: Options['access']): Promise<Source> {
  if ('file' in input) return input
  if (!(input instanceof File)) {
    if (access === 'interactive') return reopen(input)
    if (access === 'automatic' && !await canRead(input)) throw Error('Read access is unavailable.')
  }
  return selectedSource(input)
}

/** Bind one immutable snapshot per open. Only the catalog assigns persistent IDs. */
export async function localSource(input: LocalInput, {
  bookId, access, signal = new AbortController().signal,
}: Options = {}): Promise<Source> {
  signal.throwIfAborted()
  const source = await acquire(input, access)
  const { file } = source
  if (desktop && !source.desktopId && !source.handle && window.desktopComics) {
    const desktopId = await window.desktopComics.link(file)
    if (desktopId) source.desktopId = desktopId
  }
  const ref = { provider: 'local', account: 'device', item: bookId ?? source.linkedBookId ?? crypto.randomUUID() }
  const revision = JSON.stringify([file.size, file.lastModified])
  const provider: StorageProvider<File> = {
    async metadata(key) {
      if (!sameSource(key, ref)) throw new ProviderError('missing')
      return { ...ref, revision, ...fileMetadata(file) }
    },
    async read(key) {
      if (!sameSource(key, ref)) throw new ProviderError('missing')
      if (key.revision !== revision) throw new ProviderError('changed')
      return file
    },
  }
  return { ...source, file: await readFile(provider, ref, signal) }
}

export async function pick(): Promise<Source | null> {
  const item = await pickFile()
  return item ? localSource(item) : null
}

export function dropLocal(files: FileList) {
  return localSource(fromDrop(files))
}
