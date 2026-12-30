import { BlobReader, BlobWriter, ZipReader, type FileEntry } from '@zip.js/zip.js/lib/zip-core-native.js'
import { pageIndices } from './entries'
import type { Reply, Request } from './protocol'

let reader: ZipReader<Blob> | undefined
let pages: FileEntry[] = []

async function handle(request: Request) {
  switch (request.type) {
    case 'open': {
      reader = new ZipReader(new BlobReader(request.file), { useWebWorkers: false })
      const files = (await reader.getEntries()).filter((entry): entry is FileEntry => !entry.directory)
      pages = pageIndices(files.map(entry => entry.filename)).map(i => files[i])
      return pages.length
    }
    case 'page': {
      const entry = pages[request.index]
      if (!entry) throw new RangeError('Page outside archive')
      const extension = entry.filename.split('.').pop()!.toLowerCase()
      const mime = 'image/' + (extension === 'jpg' ? 'jpeg' : extension)
      return entry.getData(new BlobWriter(mime), { checkSignature: true, useWebWorkers: false })
    }
    case 'close':
      pages = []
      await reader?.close()
      reader = undefined
      return 0
  }
}

export async function receive({ data }: MessageEvent<Request>) {
  const { id } = data
  try {
    const value = await handle(data)
    postMessage({ id, value } satisfies Reply)
  } catch (error) {
    postMessage({ id, error: error instanceof Error ? error.message : 'Cannot read CBZ' } satisfies Reply)
  }
}

globalThis.onmessage = receive
