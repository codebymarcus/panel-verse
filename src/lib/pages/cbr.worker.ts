import init, { RarFile } from 'rars-decoder'
import { imageType, pageIndices } from '../archive/entries'
import type { Request, Reply } from '../archive/protocol'

const mib = 1024 ** 2
const limits = {
  maxHeaderCount: 10_000, maxHeaderBytes: 8 * mib, maxMemberOutputBytes: 128 * mib,
  maxReaderWorkspaceBytes: 64 * mib, maxRar50DictionaryBytes: 32 * mib,
  maxRar50BufferedMemberBytes: 4 * mib, allowRar3VmPrograms: false, salvage: false,
}
const encrypted = 'This CBR is encrypted. Choose an unencrypted copy.'
const multipart = 'Multipart CBRs are unsupported. Choose a single-volume archive.'
const oversized = 'This CBR exceeds decoder limits. Split it into smaller archives with at most 10,000 entries and 128 MiB per page.'
const damaged = 'Cannot decode this CBR. Choose a complete, undamaged RAR4 or RAR5 archive.'
class CbrError extends Error {}

let archive: RarFile | undefined
let pages: { index: number; type: string; size: number }[] = []

function close() {
  archive?.free()
  archive = undefined
  pages = []
}

function indexPages(reader: RarFile) {
  if (reader.isVolume) throw new CbrError(multipart)
  if (reader.needsPassword) throw new CbrError(encrypted)
  if (reader.truncation()) throw new CbrError(damaged)
  const entries = reader.entries()
  try {
    if (entries.length > limits.maxHeaderCount) throw new CbrError(oversized)
    const names = entries.map(entry => {
      if (entry.isSplitBefore || entry.isSplitAfter) throw new CbrError(multipart)
      if (entry.isEncrypted) throw new CbrError(encrypted)
      return entry.isDirectory || entry.isLink ? '' : entry.name
    })
    const indices = pageIndices(names)
    if (!indices.length) throw new CbrError('Choose a CBR containing JPEG, PNG, WebP, GIF or AVIF pages.')
    return indices.map(index => {
      const size = entries[index].size
      if (size > limits.maxMemberOutputBytes) throw new CbrError(oversized)
      return { index, type: imageType(names[index]), size }
    })
  } finally {
    entries.forEach(entry => entry.free())
  }
}

function explain(error: unknown) {
  if (error instanceof CbrError) return error.message
  const code = error && typeof error === 'object' && 'code' in error ? error.code : ''
  const reason = String(code) + ' ' + String(error)
  if (/volume/i.test(reason)) return multipart
  if (/password|encrypt/i.test(reason)) return encrypted
  if (/workspace|dictionary/i.test(reason)) {
    return 'This CBR needs too much decoder memory. Choose a non-solid copy or repack with a smaller dictionary.'
  }
  if (/limit|too large|past.declared.size/i.test(reason)) return oversized
  return damaged
}

export async function receive(request: Request): Promise<Reply | undefined> {
  const { id } = request
  try {
    if (request.type === 'close') {
      close()
      return
    }
    if (request.type === 'open') {
      close()
      if (request.file.size > 256 * mib) throw new CbrError('Choose a CBR within the 256 MiB limit.')
      await init()
      archive = new RarFile(new Uint8Array(await request.file.arrayBuffer()), undefined, limits)
      pages = indexPages(archive)
      return { id, value: pages.length }
    }
    const page = pages[request.index]
    if (!archive || !page) throw new CbrError('Page outside archive')
    // The decoder enforces the output ceiling during extraction, before copying to JS.
    const bytes = archive.readAt(page.index, undefined, limits)
    if (bytes.length > limits.maxMemberOutputBytes) throw new CbrError(oversized)
    if (bytes.length !== page.size) throw new CbrError(damaged)
    return { id, value: new Blob([bytes], { type: page.type }) }
  } catch (error) {
    if (request.type === 'open') close()
    return { id, error: explain(error) }
  }
}

globalThis.onmessage = async ({ data }: MessageEvent<Request>) => {
  const reply = await receive(data)
  if (reply) postMessage(reply)
}
