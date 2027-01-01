// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { expect, test } from 'vitest'
import { pageIndices } from '../archive/entries'
import { formatOf } from './formats'

test('the decoder evaluation does not enable CBR imports', () => {
  expect(formatOf('probe.cbr')).toBeUndefined()
})

// See docs/decisions/cbr.md for the isolated Chromium and RAR fixtures.
test.skipIf(!process.env.CBR_PROBE_DIR)('decodes local RAR fixtures offline and bounds extraction', () => {
  const output = execFileSync(process.execPath, ['tests/cbr-probe.mjs'], {
    encoding: 'utf8', timeout: 90000,
  })
  const result = JSON.parse(output)
  expect(result.remoteRequests).toEqual([])
  expect(result.cancelled).toBe(true)
  expect(result.limit).toBe('RESOURCE_LIMIT')
  expect(result.headers).toBe('RESOURCE_LIMIT')
  expect(result.workspace).toBe('RESOURCE_LIMIT')
  expect(result.large.expected).toBeGreaterThanOrEqual(16 * 1024 * 1024)
  expect(result.large.images).toEqual([result.large.expected])
  expect(result.large.peak).toBeLessThan(96 * 1024 * 1024)
  expect(result.damaged).toBe(true)
  expect(result.archives).toHaveLength(4)
  for (const archive of result.archives) {
    const labels = pageIndices(archive.names).map(index => archive.names[index])
    expect(labels).toEqual(['2.png', '10.png'])
    expect(archive.matches).toBe(true)
    expect(archive.solid).toBe(archive.file.endsWith('s.rar'))
  }
}, 95000)
