// @vitest-environment node
import { afterEach, expect, test, vi } from 'vitest'
import { BlobReader, Uint8ArrayReader, Uint8ArrayWriter, ZipReader, ZipWriter } from '@zip.js/zip.js'
import { numberedCbz } from '@/test/fixtures'
import { openArchive } from './archive'
import type { Reply, Request } from './protocol'
import { indexPages, readPage } from './limits'

afterEach(() => { vi.unstubAllGlobals() })

async function book(names: string[], password?: string) {
  const writer = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false })
  for (const name of names) {
    await writer.add(name, new Uint8ArrayReader(new Uint8Array([1, 2, 3])), { password })
  }
  return new File([new Uint8Array(await writer.close())], 'test.cbz')
}

const limits = { entries: 2, pageBytes: 3 }

async function index(file: File, options = limits) {
  const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false })
  try {
    return await indexPages(reader, options)
  } finally {
    await reader.close()
  }
}

test('rejects archives without readable pages and password protected pages', async () => {
  await expect(index(await book([]))).rejects.toThrow(/no supported images/i)
  await expect(index(await book(['notes.txt']))).rejects.toThrow(/no supported images/i)
  await expect(index(await book(['1.png'], 'test'))).rejects.toThrow(/encrypted/i)
})

test('counts all entries including metadata and accepts exactly the configured limits', async () => {
  const pages = await index(await book(['1.png', 'notes.txt']))
  expect(pages).toHaveLength(1)
  expect((await readPage(pages[0], limits)).size).toBe(3)
  await expect(index(await book(['1.png', '2.png', 'notes.txt']))).rejects.toThrow(/2 entries/i)
})

test('checks declared page sizes before extraction', async () => {
  await expect(index(await book(['1.png']), { ...limits, pageBytes: 2 })).rejects.toThrow(/2 bytes/i)
})

test('stops streaming as soon as cumulative output exceeds the limit', async () => {
  const [page] = await index(await book(['1.png']))
  const completed = vi.fn()
  vi.spyOn(page, 'getData').mockImplementation(async output => {
    const writer = (output as WritableStream<Uint8Array>).getWriter()
    await writer.write(new Uint8Array(2))
    await writer.write(new Uint8Array(2))
    completed()
    return output
  })
  await expect(readPage(page, limits)).rejects.toThrow(/3 bytes/i)
  expect(completed).not.toHaveBeenCalled()
})

test('terminates a failed archive and opens a valid one immediately afterward', async () => {
  vi.stubGlobal('onmessage', null)
  const { receive } = await import('./archive.worker')
  const terminate = vi.fn()
  vi.stubGlobal('Worker', class {
    onmessage!: (event: { data: Reply }) => void
    terminate = terminate
    postMessage(data: Request) {
      if (data.type === 'close') return
      vi.stubGlobal('postMessage', (reply: Reply) => this.onmessage({ data: reply }))
      void receive(new MessageEvent('message', { data }))
    }
  })
  const bytes = new Uint8Array(await numberedCbz(2))
  const truncated = new File([bytes.slice(0, -22)], 'broken.cbz')
  await expect(openArchive(truncated)).rejects.toThrow(/damaged|incomplete/i)
  expect(terminate).toHaveBeenCalledOnce()
  const valid = await openArchive(new File([bytes], 'valid.cbz'))
  expect(valid.count).toBe(2)
  expect((await valid.page(0)).type).toBe('image/png')
  valid.close()
})
