import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { env } from 'node:process'
import { URL } from 'node:url'
import { makePdf } from './pdf-fixture.mjs'

// Run after building dist, using the same optional Chrome setup as pdf-probe.mjs.
const { chromium } = createRequire(resolve(env.PDF_PROBE_DIR, 'package.json'))('playwright-core')
const dir = resolve('dist')
const adapter = (await readdir(resolve(dir, 'assets'))).find(name => /^pdf-.*\.js$/.test(name))
assert.ok(adapter)
const context = await chromium.launchPersistentContext('', {
  executablePath: env.PDF_CHROME, headless: true,
  args: ['--headless=new', '--disable-background-networking',
    '--disable-extensions-except=' + dir, '--load-extension=' + dir],
})
try {
  const errors = []
  context.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()) })
  await context.setOffline(true)
  const sw = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 8000 })
  const tab = await context.newPage()
  tab.on('pageerror', error => errors.push(error.message))
  await tab.goto(new URL('index.html', sw.url()).href)
  const fixture = await tab.evaluate(makePdf)
  const big = await tab.evaluate(makePdf, 8192)
  assert.ok(big.includes('/Width 8192'))
  const locked = await readFile('src/test/locked.pdf', 'latin1')
  const result = await tab.evaluate(async ({ adapter, fixture, big, locked }) => {
    const { document, File, AbortController, createImageBitmap, setTimeout } = globalThis
    const { openPdf } = await import('./assets/' + adapter)
    const file = text => new File([Uint8Array.from(text, c => c.charCodeAt(0))], 'check.pdf')
    let workers = 0
    globalThis.Worker = class extends globalThis.Worker {
      constructor(...args) { super(...args); workers++ }
      terminate() { workers--; super.terminate() }
    }
    const info = async blob => {
      const image = await createImageBitmap(blob)
      const canvas = document.createElement('canvas')
      canvas.width = 64
      canvas.height = 64
      const ctx = canvas.getContext('2d')
      ctx.drawImage(image, 0, 0, 64, 64)
      const data = ctx.getImageData(0, 0, 64, 64).data
      const stats = [blob.type, image.width, image.height, ...data.slice(0, 3), Math.min(...data)]
      image.close()
      return stats
    }
    const errorOf = promise => promise.then(() => 'unexpected success', e => e.message)
    const password = await errorOf(openPdf(file(locked)))
    const malformed = await errorOf(openPdf(file('broken')))
    const oversized = await openPdf(file(big))
    const rejectedImage = await oversized.page(2).then(info, e => e.message)
    const recovered = await info(await oversized.page(3))
    oversized.close()
    const controller = new AbortController()
    const first = await openPdf(file(fixture), controller.signal)
    const proto = globalThis.HTMLCanvasElement.prototype
    const original = proto.getContext
    const tracked = []
    proto.getContext = function (...args) {
      if (this.width === 6000 && this.height === 4000 && !tracked.length) {
        tracked.push(this)
        globalThis.queueMicrotask(() => controller.abort())
      }
      return original.apply(this, args)
    }
    const cancelled = await errorOf(first.page(2))
    proto.getContext = original
    const released = tracked[0]?.width === 0 && tracked[0].height === 0
    const pdf = await openPdf(file(fixture))
    const samples = []
    for (const index of [0, 3, 1, 2, 2]) samples.push(await info(await pdf.page(index)))
    pdf.close()
    await new Promise(resolve => setTimeout(resolve, 650))
    return { count: pdf.count, password, recovered, malformed, rejectedImage, cancelled, released, samples, workers }
  }, { adapter, fixture, big, locked })
  globalThis.console.log(result, errors)
  assert.deepEqual(errors, [])
  assert.equal(result.count, 4)
  assert.match(result.password, /password/i)
  assert.match(result.malformed, /damaged/)
  assert.match(result.rejectedImage, /24 million/)
  assert.deepEqual(result.recovered, result.samples[1])
  assert.match(result.cancelled, /closed/)
  assert.ok(result.released)
  assert.equal(result.workers, 0)
  const [first, last, rotated, large, repeated] = result.samples
  assert.deepEqual(first.slice(0, 6), ['image/png', 600, 1000, 255, 255, 255])
  assert.ok(first[6] < 200)
  assert.deepEqual(last.slice(0, 6), ['image/png', 800, 600, 0, 255, 0])
  assert.deepEqual(rotated.slice(0, 6), ['image/png', 1200, 400, 255, 0, 0])
  assert.deepEqual(large.slice(0, 5), ['image/png', 6000, 4000, 0, 0])
  assert.ok(large[5] >= 254)
  assert.deepEqual(large, repeated)
} finally {
  await context.close()
}
