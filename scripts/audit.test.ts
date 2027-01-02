// @vitest-environment node
import { mkdtemp, mkdir, readFile, rm, writeFile, copyFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'

import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { audit } from './audit.mjs'

let dir: string
const policy = { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';" }
const manifest = { content_security_policy: policy, manifest_version: 3, permissions: ['storage'], background: { service_worker: 'action.js', type: 'module' } }
const put = (file: string, text: string) => writeFile(join(dir, file), text)
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'panel-verse-audit-'))
  await mkdir(join(dir, 'assets'))
  await copyFile('node_modules/@bitplane/rars/browser/wasm/rars_wasm_bg.wasm', join(dir, 'assets/decoder.wasm'))
  await put('manifest.json', JSON.stringify(manifest))
  await put('index.html', '<script type="module" src="./assets/app.js"></script>')
  await put('action.js', 'chrome.runtime.getURL("index.html")')
  await put('assets/app.js', 'new Worker(new URL(new URL("archive.worker.js", import.meta.url).href,``+import.meta.url))')
  await put('assets/archive.worker.js', 'const svg = "http://www.w3.org/2000/svg"')
  await copyFile('THIRD_PARTY_NOTICES.md', join(dir, 'THIRD_PARTY_NOTICES.md'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

test('accepts local scripts and the nested Vite worker URL', async () => {
  const assets = JSON.parse(await readFile('scripts/pdf-assets.json', 'utf8'))
  await expect(audit(dir)).rejects.toThrow(/Missing PDF asset/)
  for (const name of Object.keys(assets)) {
    const source = /\.ttf$|LICENSE_OFL$/.test(name)
      ? 'vendor/pdf-fonts/' + name.split('/')[1]
      : 'node_modules/pdfjs-dist/' + name
    const dest = join(dir, 'pdf', name)
    await mkdir(dirname(dest), { recursive: true })
    await copyFile(source, dest)
  }
  await expect(audit(dir)).resolves.toBeUndefined()
  await put('pdf/build/pdf.worker.min.mjs', 'modified')
  await expect(audit(dir)).rejects.toThrow(/PDF asset hash/)
})

test('a decoder worker must reference a packaged WebAssembly binary', async () => {
  await put('assets/archive.worker.js', 'new URL("./missing.wasm", import.meta.url)')
  await expect(audit(dir)).rejects.toThrow(/missing\.wasm/)
})

test('rejects a modified decoder', async () => {
  await put('assets/decoder.wasm', 'fixture')
  await expect(audit(dir)).rejects.toThrow(/hash/)
})

test.each([undefined, { ...policy, sandbox: 'extra' }, {
  extension_pages: policy.extension_pages.replace('wasm-unsafe-eval', 'unsafe-eval'),
}])('rejects a missing or changed extension policy %j', async content_security_policy => {
  await put('manifest.json', JSON.stringify({ ...manifest, content_security_policy }))
  await expect(audit(dir)).rejects.toThrow(/policy/)
})

test.each([
  ['assets/archive.worker.js', 'new URL("https://example.com/decoder.wasm", import.meta.url)'],
  ['assets/archive.worker.js', 'new URL("../../decoder.wasm", import.meta.url)'],
  ['assets/archive.worker.js', 'new URL("./decoder.wasm", base)'],
  ['assets/archive.worker.js', 'fetch("https://example.com/decoder.wasm")'],
  ['index.html', '<script src="https://example.com/app.js"></script>'],
  ['index.html', '<script src="//example.com/app.js"></script>'],
  ['index.html', '<script>alert(1)</script>'],
  ['manifest.json', JSON.stringify({ ...manifest, host_permissions: ['<all_urls>'] })],
  ['manifest.json', JSON.stringify({ ...manifest, optional_host_permissions: ['https://example.com/*'] })],
  ['manifest.json', JSON.stringify({ ...manifest, permissions: ['storage', 'tabs'] })],
  ['manifest.json', JSON.stringify({ ...manifest, background: { ...manifest.background, service_worker: 'gone.js' } })],
  ['manifest.json', JSON.stringify({ ...manifest, background: { ...manifest.background, service_worker: 'index.html' } })],
  ['assets/app.js', 'new Worker(new URL("archive.worker.js", base))'],
  ['assets/app.js', 'new Worker(new URL("missing.js", import.meta.url))'],
  ['assets/app.js', 'new Worker("https://example.com/worker.js")'],
  ['assets/archive.worker.js', 'importScripts("//example.com/code.js")'],
  ['assets/pdf.mjs', 'new Worker("https://example.com/pdf.worker.mjs", { type: "module" })'],
  ['assets/pdf.worker.mjs', 'fetch("https://example.com/cmaps/Identity.bcmap")'],
  ['assets/pdf.worker.mjs', 'import("./absent-decoder.mjs")'],
  ['assets/extra.js', 'import("https://example.com/module.js")'],
  ['assets/extra.js', 'import "../../outside.js"'],
  ['assets/extra.js', 'import "./gone.js"'],
  ['assets/extra.js', 'fetch("https://example.com/data")'],
  ['THIRD_PARTY_NOTICES.md', 'incomplete'],
])('rejects unsafe or incomplete %s (%#)', async (file, contents) => {
  await put(file, contents)
  await expect(audit(dir)).rejects.toThrow()
})
