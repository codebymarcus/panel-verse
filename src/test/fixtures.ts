import { crc32, deflateSync } from 'node:zlib'
import { Uint8ArrayReader, Uint8ArrayWriter, ZipWriter } from '@zip.js/zip.js'

// Five rows of three pixels per digit, scaled up for manual reading tests.
const digits = [
  '111101101101111', '010110010010111', '111001111100111', '111001111001111',
  '101101111001001', '111100111001111', '111100111101111', '111001010010010',
  '111101111101111', '111101111001111',
]

function chunk(type: string, data: Buffer) {
  const result = Buffer.alloc(12 + data.length)
  result.writeUInt32BE(data.length)
  result.write(type, 4)
  data.copy(result, 8)
  result.writeUInt32BE(crc32(result.subarray(4, -4)), result.length - 4)
  return result
}

function numberedPng(page: number, landscape: boolean) {
  const width = landscape ? 960 : 480
  const height = 720
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // 8-bit grayscale
  const stride = width + 1
  const pixels = Buffer.alloc(stride * height, 245)
  for (let y = 0; y < height; y++) pixels[y * stride] = 0 // unfiltered row

  const label = String(page)
  const scale = Math.min(48, Math.floor(width / (4 * label.length + 1)))
  const left = Math.floor((width - (4 * label.length - 1) * scale) / 2)
  const top = Math.floor((height - 5 * scale) / 2)
  for (let i = 0; i < label.length; i++) {
    const glyph = digits[Number(label[i])]
    for (let cell = 0; cell < glyph.length; cell++) {
      if (glyph[cell] === '0') continue
      const x = left + (4 * i + cell % 3) * scale
      const y = top + Math.floor(cell / 3) * scale
      for (let row = y; row < y + scale; row++) {
        const start = row * stride + 1 + x
        pixels.fill(32, start, start + scale)
      }
    }
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0)),
  ])
}

export async function numberedCbz(count: number, landscapePages: number[] = []) {
  const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false })
  // Store in reverse order to reveal readers relying on ZIP insertion order.
  for (let page = count; page > 0; page--) {
    await zip.add(`${page}.png`, new Uint8ArrayReader(numberedPng(page, landscapePages.includes(page))))
  }
  return zip.close()
}
