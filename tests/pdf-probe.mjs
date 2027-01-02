import { makePdf } from './pdf-fixture.mjs'
import { mkdtemp, copyFile, readFile, writeFile, rm, cp } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { env, stdout } from 'node:process'
import { URL } from 'node:url'

const root = resolve(env.PDF_PROBE_DIR)
const requireProbe = createRequire(join(root, 'package.json'))
const { chromium } = requireProbe('playwright-core')
const pkg = join(root, 'node_modules/pdfjs-dist')
if (requireProbe('pdfjs-dist/package.json').version !== '6.5.438') throw Error('Expected PDF.js 6.5.438')
const dir = await mkdtemp(join(tmpdir(), 'panel-verse-pdf-'))
const remoteRequests = []
const resources = new Set()
let context
try {
  const manifest = JSON.parse(await readFile('public/manifest.json', 'utf8'))
  await writeFile(join(dir, 'manifest.json'), JSON.stringify({ ...manifest, name: 'Offline PDF probe' }))
  await writeFile(join(dir, 'action.js'), 'chrome.runtime.onInstalled.addListener(() => {})')
  await writeFile(join(dir, 'index.html'), '<!doctype html><title>PDF probe</title>')
  for (const file of ['pdf.min.mjs', 'pdf.worker.min.mjs']) {
    await copyFile(join(pkg, 'build', file), join(dir, file))
  }
  for (const folder of ['cmaps', 'standard_fonts', 'iccs', 'wasm']) {
    await cp(join(pkg, folder), join(dir, folder), { recursive: true, filter: path => !/quickjs/i.test(path) })
  }
  context = await chromium.launchPersistentContext('', {
    executablePath: env.PDF_CHROME, headless: true,
    args: ['--headless=new', '--disable-background-networking',
      '--disable-extensions-except=' + dir, '--load-extension=' + dir],
  })
  context.on('request', request => {
    const url = new URL(request.url())
    if (/^https?:/.test(url.protocol)) remoteRequests.push(url.href)
    else resources.add(url.pathname)
  })
  await context.setOffline(true)
  const sw = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 8000 })
  const tab = await context.newPage()
  let dialogs = 0
  tab.on('dialog', dialog => { dialogs++; return dialog.dismiss() })
  await tab.goto(new URL('index.html', sw.url()).href)
  const pages = context.pages().length
  const fixture = await tab.evaluate(makePdf)
  const result = await tab.evaluate(async body => {
    const { document, Worker, performance, location } = globalThis
    const pdf = await import('./pdf.min.mjs')
    const start = () => performance.now()
    const asset = name => new URL(name + '/', location.href).href
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const rendered = []
    const sizes = []
    const times = []
    async function session(work) {
      const port = new Worker('./pdf.worker.min.mjs', { type: 'module' })
      const worker = new pdf.PDFWorker({ port })
      const loading = pdf.getDocument({
        data: Uint8Array.from(body, c => c.charCodeAt(0)), worker,
        cMapUrl: asset('cmaps'), cMapPacked: true, standardFontDataUrl: asset('standard_fonts'),
        wasmUrl: asset('wasm'), iccUrl: asset('iccs'), useWorkerFetch: true,
        useSystemFonts: false, enableXfa: false, useWasm: true,
        maxImageSize: 24000000, canvasMaxAreaInBytes: 96000000, stopAtErrors: true,
      })
      try {
        const doc = await loading.promise
        if (doc.numPages !== 4) throw Error('Wrong page count')
        return await work(doc)
      } finally {
        try { await loading.destroy() } finally { worker.destroy(); port.terminate() }
      }
    }
    async function render(doc, index, abort = false) {
      const t = start()
      const page = await doc.getPage(index + 1)
      const base = page.getViewport({ scale: 1 })
      const scale = Math.min(1, 8192 / Math.max(base.width, base.height), Math.sqrt(24000000 / (base.width * base.height)))
      const viewport = page.getViewport({ scale })
      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      if (!canvas.width || !canvas.height || canvas.width * canvas.height > 24000000) throw Error('Invalid raster')
      const task = page.render({ canvas, viewport, annotationMode: pdf.AnnotationMode.DISABLE })
      if (abort) task.onContinue = () => task.cancel()
      try {
        await task.promise
        rendered.push(index)
        sizes.push([canvas.width, canvas.height])
        times.push(Math.round(start() - t))
        if (index === 0) {
          const data = ctx.getImageData(0, 0, 300, 500).data
          return data.filter((value, i) => i % 4 === 0 && value < 128).length
        }
        return [...ctx.getImageData(10, 10, 1, 1).data].slice(0, 3)
      } catch (error) {
        if (abort && error.name === 'RenderingCancelledException') return true
        throw error
      } finally {
        canvas.width = canvas.height = 0
        page.cleanup()
      }
    }
    const measurements = await session(async doc => {
      const textPixels = await render(doc, 0)
      const renderedPages = rendered.slice()
      const rotatedPixel = await render(doc, 1)
      const imagePixel = await render(doc, 2)
      const cancelled = await render(doc, 2, true)
      return { textPixels, renderedPages, rotatedPixel, imagePixel, cancelled, sizes: sizes.slice(), times: times.slice() }
    })
    const reopened = await session(async doc => (await render(doc, 0)) > 50)
    return { ...measurements, reopened, released: !canvas.width && !canvas.height,
      noControls: !document.querySelector('a,input,form,iframe,object,embed') }
  }, fixture)
  const inactive = result.noControls && !dialogs && context.pages().length === pages && tab.url().endsWith('/index.html')
  stdout.write(JSON.stringify({ ...result, inactive, chrome: context.browser().version(), resources: [...resources], remoteRequests }))
} finally {
  await context?.close()
  await rm(dir, { recursive: true, force: true })
}
