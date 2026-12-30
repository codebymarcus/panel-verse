import type { FileEntry, ZipReader } from '@zip.js/zip.js/lib/zip-core-native.js'
import { pageIndices } from './entries'

const mib = 1024 * 1024
const defaults = { entries: 10_000, pageBytes: 128 * mib }

export class ArchiveError extends Error {}

function tooLarge(bytes: number) {
  const size = bytes % mib === 0 ? `${bytes / mib} MiB` : `${bytes} bytes`
  return new ArchiveError(`A page exceeds the ${size} limit. Choose a copy with smaller images.`)
}

export async function indexPages(reader: ZipReader<Blob>, limits = defaults) {
  const files: FileEntry[] = []
  let count = 0
  for await (const entry of reader.getEntriesGenerator()) {
    if (++count > limits.entries) {
      throw new ArchiveError(`This CBZ exceeds the limit of ${limits.entries} entries. Split it into smaller archives.`)
    }
    if (!entry.directory) files.push(entry)
  }
  const indices = pageIndices(files.map(file => file.filename))
  if (!indices.length) {
    throw new ArchiveError('No supported images found. Choose a CBZ containing JPEG, PNG, WebP, GIF or AVIF pages.')
  }
  return indices.map(index => {
    const page = files[index]
    if (page.encrypted) throw new ArchiveError('This CBZ contains encrypted pages. Choose an unencrypted copy.')
    if (page.uncompressedSize > limits.pageBytes) throw tooLarge(limits.pageBytes)
    return page
  })
}

export async function readPage(entry: FileEntry, limits = defaults) {
  const chunks: BlobPart[] = []
  let written = 0
  const output = new WritableStream<Uint8Array>({
    write(chunk) {
      // Reject the write before retaining excess data, even if the ZIP header understated its size.
      if (chunk.byteLength > limits.pageBytes - written) throw tooLarge(limits.pageBytes)
      written += chunk.byteLength
      chunks.push(new Uint8Array(chunk))
    },
  })
  await entry.getData(output, { checkSignature: true, useWebWorkers: false })
  const extension = entry.filename.split('.').pop()!.toLowerCase()
  return new Blob(chunks, { type: 'image/' + (extension === 'jpg' ? 'jpeg' : extension) })
}
