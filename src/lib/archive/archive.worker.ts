import { BlobReader, ZipReader, type FileEntry } from '@zip.js/zip.js/lib/zip-core-native.js'
import { ArchiveError, indexPages, readPage } from './limits'
import type { Reply, Request } from './protocol'

let reader: ZipReader<Blob> | undefined
let pages: FileEntry[] = []

async function handle(request: Request) {
  switch (request.type) {
    case 'open': {
      reader = new ZipReader(new BlobReader(request.file), { useWebWorkers: false })
      pages = await indexPages(reader)
      return pages.length
    }
    case 'page': {
      const entry = pages[request.index]
      if (!entry) throw new RangeError('Page outside archive')
      return readPage(entry)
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
    if (data.type === 'open') {
      pages = []
      await reader?.close().catch(() => {})
      reader = undefined
    }
    const message = error instanceof ArchiveError ? error.message
      : data.type === 'page' ? 'This page is damaged. Try another page or another copy.'
      : 'This CBZ is damaged or incomplete. Choose another copy.'
    postMessage({ id, error: message } satisfies Reply)
  }
}

globalThis.onmessage = receive
