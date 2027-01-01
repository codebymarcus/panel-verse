// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { expect, test } from 'vitest'
import { formatOf } from './formats'

test('PDF stays unavailable during evaluation', () => {
  expect(formatOf('probe.pdf')).toBeUndefined()
})

// The optional browser setup is documented in docs/decisions/pdf.md.
test.skipIf(!process.env.PDF_PROBE_DIR)('renders only requested PDF pages locally and cancels work', () => {
  const result = JSON.parse(execFileSync(process.execPath, ['tests/pdf-probe.mjs'], {
    encoding: 'utf8', timeout: 60000,
  }))
  expect(result.renderedPages).toEqual([0])
  expect(result.remoteRequests).toEqual([])
  expect(result.inactive).toBe(true)
  expect(result.cancelled).toBe(true)
  expect(result.reopened).toBe(true)
  expect(result.sizes).toEqual([[300, 500], [600, 200], [6000, 4000]])
  expect(result.textPixels).toBeGreaterThan(50)
  expect(result.rotatedPixel).toEqual([255, 0, 0])
  // JPEG color conversion may round the blue channel to 254.
  expect(result.imagePixel.slice(0, 2)).toEqual([0, 0])
  expect(result.imagePixel[2]).toBeGreaterThanOrEqual(254)
  expect(result.resources).toContain('/pdf.worker.min.mjs')
  expect(result.resources).toContain('/standard_fonts/LiberationSans-Regular.ttf')
  expect(result.released).toBe(true)
}, 70000)
