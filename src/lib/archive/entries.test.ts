// @vitest-environment node
import { expect, test } from 'vitest'
import { Uint8ArrayReader, ZipReader } from '@zip.js/zip.js'
import { numberedCbz } from '@/test/fixtures'
import { pageIndices } from './entries'

test('indexes a real CBZ from directory metadata alone', async () => {
  const zip = new ZipReader(new Uint8ArrayReader(await numberedCbz(10)))
  try {
    const names = (await zip.getEntries()).map(entry => entry.filename)
    expect(names[0]).toBe('10.png')
    expect(sortedNames(names)).toEqual(Array.from({ length: 10 }, (_, i) => `${i + 1}.png`))
  } finally {
    await zip.close()
  }
})

function sortedNames(names: string[]) {
  return pageIndices(names).map(index => names[index])
}

test('orders pages numerically and skips non-page files', () => {
  expect(sortedNames(['10.jpg', '2.jpg', '.x.png', '__MACOSX/a.jpg', 'note.txt']))
    .toEqual(['2.jpg', '10.jpg'])
})

test('sorts full paths while preserving original indices and duplicate basenames', () => {
  expect(pageIndices([
    'vol10/1.png', 'vol2/10.png', 'vol2/1.png', 'vol2/2.png', 'vol1/1.png',
  ])).toEqual([4, 2, 3, 1, 0])
})

test('keeps archive order for numerically equivalent names', () => {
  expect(pageIndices(['02.jpg', '1.jpg', '2.jpg', '02.jpg'])).toEqual([1, 0, 2, 3])
})

test('recognizes supported suffixes case-insensitively', () => {
  const pages = ['1.JPEG', '2.JpG', '3.PNG', '4.WebP', '5.Gif', '6.AVIF']
  expect(sortedNames([...pages, '7.svg', '8.png.txt', '9bmp'])).toEqual(pages)
})

test('skips directories and metadata at any depth with either separator', () => {
  expect(pageIndices([
    'album.jpg/', 'dir.png\\', 'a/.hidden/b.jpg', 'a/__MACOSX/c.jpg',
    'a\\.hidden\\b.jpg', 'a/._cover.jpg', 'a/../b.jpg', 'a/.jpg',
  ])).toEqual([])
})
