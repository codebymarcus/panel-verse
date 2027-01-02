import { checkActive, ProviderError, request, sameSource, type SourceRef, type StorageProvider } from './contract'

/** Produce the File consumed by openPageSource. Local files pass through without copying. */
export function readFile(provider: StorageProvider<File | Uint8Array<ArrayBuffer>>, ref: SourceRef, signal: AbortSignal) {
  return request(signal, async () => {
    const info = await provider.metadata(ref, signal)
    checkActive(signal)
    if (!sameSource(info, ref)) throw new ProviderError('changed')
    const parts: BlobPart[] = []
    if (provider.stream) {
      let size = 0
      for await (const chunk of provider.stream(info, signal)) {
        checkActive(signal)
        size += chunk.byteLength
        if (size > info.size) throw new ProviderError('changed')
        parts.push(new Uint8Array(chunk))
      }
    } else {
      const data = await provider.read(info, signal)
      checkActive(signal)
      if (data instanceof File) {
        if (data.size !== info.size || data.name !== info.name || data.lastModified !== info.lastModified) {
          throw new ProviderError('changed')
        }
        return data
      }
      parts.push(data)
    }
    const file = new File(parts, info.name, { lastModified: info.lastModified })
    if (file.size !== info.size) throw new ProviderError('changed')
    return file
  })
}
