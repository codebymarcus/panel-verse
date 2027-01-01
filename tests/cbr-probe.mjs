import { Buffer } from 'node:buffer'
import { mkdtemp, copyFile, readFile, writeFile, rm, stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { env, stdout } from 'node:process'
import { URL } from 'node:url'

// The evaluated package and Chrome harness stay outside the application dependency graph.
const root = resolve(env.CBR_PROBE_DIR)
const requireProbe = createRequire(join(root, 'package.json'))
const { chromium } = requireProbe(env.CBR_PLAYWRIGHT || 'playwright-core')
const wasm = join(root, 'node_modules/@bitplane/rars/browser/wasm')
if (requireProbe('@bitplane/rars/package.json').version !== '0.13.7') throw Error('Expected rars 0.13.7')
const dir = await mkdtemp(join(tmpdir(), 'panel-verse-cbr-'))
const put = (name, data) => writeFile(join(dir, name), data)
const fixture = name => readFile(join(root, 'fixtures', name))
const remoteRequests = []
let context
try {
  await put('manifest.json', JSON.stringify({
    name: 'Offline CBR probe', version: '1.0', manifest_version: 3,
    background: { service_worker: 'action.js', type: 'module' },
    permissions: ['storage'],
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';" },
  }))
  await put('action.js', 'chrome.runtime.onInstalled.addListener(() => {})')
  await put('index.html', '<!doctype html><title>CBR probe</title>')
  for (const name of ['rars_wasm.js', 'rars_wasm_bg.wasm']) {
    await copyFile(join(wasm, name), join(dir, name))
  }
  await put('probe.js', `
    import init, { RarFile } from './rars_wasm.js'
    const mib = 1024 * 1024
    self.onmessage = async ({data: {bytes, mode}}) => {
      let archive
      try {
        const {memory} = await init()
        const limits = {
          maxHeaderCount: 10000, maxHeaderBytes: 8*mib, maxMemberOutputBytes: 128*mib,
          maxReaderWorkspaceBytes: 64*mib, maxRar50DictionaryBytes: 32*mib,
          maxRar50BufferedMemberBytes: 4*mib, allowRar3VmPrograms: false
        }
        if (bytes.length > 256*mib) throw Error('Input exceeds the probe budget')
        if (mode === 'limit') limits.maxMemberOutputBytes = mib
        if (mode === 'headers') limits.maxHeaderCount = 1
        if (mode === 'workspace') limits.maxReaderWorkspaceBytes = 1024
        archive = new RarFile(bytes, undefined, limits)
        const entries = archive.entries()
        const names = entries.map(entry => entry.name)
        const solid = entries.some(entry => entry.isSolid)
        const indexed = memory.buffer.byteLength
        const images = []
        for (let i = names.length - 1; i >= 0; i--) {
          let sent = false
          const progress = mode === 'cancel' ? () => {
            if (!sent) postMessage({started: true})
            sent = true
          } : undefined
          const image = archive.readAt(i, undefined, limits, progress)
          images[i] = mode === 'stress' ? image.length : Array.from(image)
        }
        postMessage({names, solid, images, indexed, peak: memory.buffer.byteLength})
      } catch (e) {
        postMessage({error: e.code || String(e), message: e.message})
      } finally { archive?.free() }
    }`)
  context = await chromium.launchPersistentContext('', {
    executablePath: env.CBR_CHROME, headless: true,
    args: ['--headless=new', '--disable-background-networking',
      '--disable-extensions-except=' + dir, '--load-extension=' + dir],
  })
  context.on('request', request => {
    if (/^https?:/.test(request.url())) remoteRequests.push(request.url())
  })
  await context.setOffline(true)
  const sw = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', {timeout: 8000})
  const page = await context.newPage()
  await page.goto(new URL('index.html', sw.url()).href)
  function decode(bytes, mode) {
    return page.evaluate(({bytes, mode}) => new Promise((resolve, reject) => {
      const { Worker, setTimeout, clearTimeout } = globalThis
      const worker = new Worker('./probe.js', { type: 'module' })
      const timer = setTimeout(() => { worker.terminate(); reject(Error('Decoder timeout')) }, 10000)
      worker.onerror = e => { clearTimeout(timer); worker.terminate(); reject(Error(e.message)) }
      worker.onmessage = ({data}) => {
        clearTimeout(timer)
        worker.terminate()
        resolve(data.started ? {cancelled: true} : data)
      }
      worker.postMessage({bytes: Uint8Array.from(bytes), mode})
    }), {bytes: Array.from(bytes), mode})
  }

  const stress = await fixture('stress.rar')
  const cancelled = (await decode(stress, 'cancel')).cancelled
  const limit = (await decode(stress, 'limit')).error
  const headers = (await decode(await fixture('v4s-.rar'), 'headers')).error
  const workspace = (await decode(stress, 'workspace')).error
  const large = await decode(stress, 'stress')
  large.expected = (await stat(join(root, 'fixtures', 'large.png'))).size
  const damaged = !!(await decode(stress.subarray(0, 16), 'damaged')).error
  const archives = []
  for (const file of ['v4s-.rar', 'v4s.rar', 'v5s-.rar', 'v5s.rar']) {
    const bytes = await fixture(file)
    if (bytes[6] !== Number(file[1]) - 4) throw Error('Wrong RAR generation in ' + file)
    const {images, ...info} = await decode(bytes, 'normal')
    if (info.error) throw Error(JSON.stringify(info))
    const originals = await Promise.all(info.names.map(name => {
      if (!['10.png', '2.png'].includes(name)) throw Error('Unexpected fixture member')
      return fixture(name)
    }))
    const matches = originals.every((image, i) => image.equals(Buffer.from(images[i])))
    archives.push({file, ...info, matches})
  }
  stdout.write(JSON.stringify({chrome: context.browser().version(), archives, cancelled, limit, headers, workspace, large, damaged, remoteRequests}))
} finally {
  await context?.close()
  await rm(dir, {recursive: true, force: true})
}
