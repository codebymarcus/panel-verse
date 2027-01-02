/* global document, DataTransfer, File, DragEvent */
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { env, stdout } from 'node:process'
import { ZipWriter, Uint8ArrayReader, Uint8ArrayWriter } from '@zip.js/zip.js'
import electron from 'electron'
import { makePdf } from './pdf-fixture.mjs'

const { _electron } = createRequire(resolve(env.PDF_PROBE_DIR, 'package.json'))('playwright-core')
const fixtures = resolve(env.CBR_PROBE_DIR, 'fixtures')
const zip = new ZipWriter(new Uint8ArrayWriter())
await zip.add('1.png', new Uint8ArrayReader(await readFile(join(fixtures, '2.png'))))
await zip.add('padding.bin', new Uint8ArrayReader(new Uint8Array(4 * 1024 * 1024)), { level: 0 })
const cbz = await zip.close()
const cbr = await readFile(join(fixtures, 'r5s.rar'))
const profile = await mkdtemp(join(tmpdir(), 'panel-verse-desktop-'))
const remote = []
let app
try {
  app = await _electron.launch({
    executablePath: electron, args: ['--user-data-dir=' + profile, resolve('desktop/main.mjs')],
    timeout: 20000,
  })
  let page = await app.firstWindow()
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => stdout.write(String(error) + '\n'))
  page.on('console', msg => { if (msg.type() === 'error') stdout.write(msg.text() + '\n') })
  page.on('request', req => { if (/^https?:/.test(req.url())) remote.push(req.url()) })
  await app.context().setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: 'Open comic' }).waitFor()
  assert.equal(await page.evaluate(() => !!(globalThis.chrome?.storage || globalThis.require || globalThis.process)), false)
  const folder = join(profile, 'Offline Shelf')
  const nested = join(folder, '巻 1')
  await mkdir(nested, { recursive: true })
  await writeFile(join(nested, 'Original.cbz'), cbz)
  await writeFile(join(folder, 'Other.cbr'), cbr)
  await writeFile(join(folder, 'ignore.txt'), 'ignored')
  // Supply the OS dialog result in the main process. The page never receives a path.
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
  }, folder)
  assert.equal(await page.evaluate(path => globalThis.desktopComics.start(path), folder), null)
  await page.getByRole('button', { name: 'Import Folder' }).click()
  await page.getByRole('button', { name: 'Open Offline Shelf 2 comics' }).waitFor()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel('Reading mode').selectOption('single')
  const config = join(profile, 'test-client.json')
  await writeFile(config, JSON.stringify({ installed: { client_id: 'test.apps.googleusercontent.com' } }))
  const driveZip = new ZipWriter(new Uint8ArrayWriter())
  for (const i of [1, 2, 3]) await driveZip.add(i + '.png', new Uint8ArrayReader(await readFile(join(fixtures, '2.png'))))
  const driveBytes = await driveZip.close()
  await app.evaluate(({ dialog, shell }, { path, data, image }) => {
    const bytes = Uint8Array.from(globalThis.atob(data), c => c.charCodeAt(0))
    const child = { id: 'child', parents: ['test-id'], name: 'Test.cbz', size: String(bytes.length),
      version: '7', capabilities: { canDownload: true } }
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
    const localFetch = globalThis.fetch
    const scope = 'https://www.googleapis.com/auth/drive.file'
    const readonly = 'https://www.googleapis.com/auth/drive.readonly'
    let grant = scope
    shell.openExternal = async href => {
      const params = new globalThis.URL(href).searchParams
      grant = params.get('scope')
      if (grant === readonly ? params.has('trigger_onepick') :
        params.get('allow_folder_selection') !== 'true' || grant !== scope) throw Error('Unexpected grant')
      const target = new globalThis.URL(params.get('redirect_uri'))
      if (target.hostname !== '127.0.0.1') throw Error('Expected loopback')
      target.search = new globalThis.URLSearchParams({
        state: params.get('state'), code: 'fake', scope: grant, ...(grant === scope && { picked_file_ids: 'test-id' }),
      }).toString()
      await localFetch(target)
    }
    globalThis.fetch = async (url, options) => {
      if (url === 'https://lh3.googleusercontent.com/test') {
        return new globalThis.Response(Uint8Array.from(globalThis.atob(image), c => c.charCodeAt(0)),
          { headers: { 'content-type': 'image/png' } })
      }
      if (url.includes('/drive/v3/') && options?.method && options.method !== 'GET') throw Error('Unexpected write')
      if (url.includes('/files/child?')) return url.includes('alt=media')
        ? new globalThis.Response(bytes) : globalThis.Response.json(child)
      if (url === 'https://oauth2.googleapis.com/token') return globalThis.Response.json({
        access_token: 'fixture-token', refresh_token: 'fixture-refresh', scope: grant,
      })
      if (url.startsWith('https://www.googleapis.com/drive/v3/about?')) {
        return globalThis.Response.json({ user: { permissionId: 'user-id', displayName: 'Test Reader' } })
      }
      if (url.startsWith('https://www.googleapis.com/drive/v3/files/test-id?')) {
        return globalThis.Response.json({ id: 'test-id', name: 'Shelf', mimeType: 'application/vnd.google-apps.folder' })
      }
      if (url.startsWith('https://www.googleapis.com/drive/v3/files?')) {
        return globalThis.Response.json({ files: [
          child, ...(grant === readonly ? [
            { ...child, id: 'another', name: 'Second.cbz', thumbnailLink: 'https://lh3.googleusercontent.com/test' },
            ...Array.from({ length: 12 }, (_, i) => ({ ...child, id: 'extra' + i, name: 'Title ' + i + '.cbz' })),
          ] : []),
        ] })
      }
      throw Error('Unexpected request')
    }
  }, { path: config, image: (await readFile(join(fixtures, '2.png'))).toString('base64'), data: Buffer.from(driveBytes).toString("base64") })
  await page.getByRole('button', { name: 'Choose client JSON' }).click()
  const remember = page.getByLabel('Remember this connection')
  await page.getByRole('button', { name: 'Connect and choose files' }).waitFor()
  const persistent = await remember.count() > 0
  if (persistent) await remember.check()
  await page.getByRole('button', { name: 'Connect and choose files' }).click()
  const settings = page.getByRole('dialog')
  await settings.getByText('Selection verified.').waitFor()
  await settings.getByText('Shelf/Test.cbz').waitFor()
  await settings.getByRole('button', { name: 'Enable full folder scans' }).click()
  await settings.getByText('Shelf/Second.cbz').waitFor()
  await page.getByRole('button', { name: 'Refresh selection' }).click()
  await settings.getByText('Selection refreshed.').waitFor()
  await settings.getByText('Test Reader').waitFor()
  await page.getByRole('button', { name: 'Check connection' }).click()
  await settings.getByText('Account verified.').waitFor()
  await page.getByRole('button', { name: 'Done' }).click()
  let shelf = page.getByRole('region', { name: 'Google Drive comics' })
  await shelf.getByText('Shelf/Test.cbz').waitFor()
  await shelf.locator('[data-item="another"] img').waitFor()
  if (env.DRIVE_PREVIEW) await shelf.screenshot({ path: join(env.DRIVE_PREVIEW, 'list.png') })
  await shelf.getByLabel('Search Drive comics').fill('missing')
  await shelf.getByText('No matching comics.').waitFor()
  await shelf.getByLabel('Search Drive comics').fill('shelf')
  await shelf.getByText('Shelf/Test.cbz').waitFor()
  await shelf.getByLabel('Drive format').selectOption('pdf')
  await shelf.getByText('No matching comics.').waitFor()
  await shelf.getByLabel('Drive format').selectOption('cbz')
  await shelf.getByRole('button', { name: 'Refresh Drive' }).click()
  await shelf.getByText('Selection refreshed.').waitFor()
  const drivePage = index => page.waitForFunction(n => [...document.images].some(img =>
    img.alt === 'Page ' + n + ' of 3' && img.naturalWidth > 0), index, { timeout: 9000 })
  await shelf.getByLabel('Search Drive comics').fill('Shelf')
  await shelf.getByLabel('Sort Drive comics').selectOption('reverse')
  await shelf.getByRole('button', { name: 'Grid', exact: true }).click()
  const star = shelf.getByRole('button', { name: 'Favorite Test' })
  await star.click()
  await shelf.locator('button[aria-label="Favorite Test"][aria-pressed=true]').waitFor()
  const selected = shelf.getByRole('button', { name: 'Read Drive comic Test' })
  await selected.scrollIntoViewIfNeeded()
  const scroll = await shelf.locator('ul').evaluate(el => el.scrollTop)
  assert.ok(scroll > 0)
  await selected.click()
  await drivePage(1)
  const resetZoom = page.getByRole('button', { name: 'Reset zoom' })
  const initialZoom = await resetZoom.innerText()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  assert.notEqual(await resetZoom.innerText(), initialZoom)
  await resetZoom.click()
  await page.keyboard.press('ArrowRight')
  await drivePage(2)
  await page.getByRole('button', { name: 'Back to Library' }).first().click()
  assert.equal(await page.getByRole('button', { name: /^Read Test/ }).count(), 0)
  await shelf.getByText('Page 2 of 3').waitFor()
  assert.equal(await shelf.getByLabel('Search Drive comics').inputValue(), 'Shelf')
  assert.ok(Math.abs(await shelf.locator('ul').evaluate(el => el.scrollTop) - scroll) < 3)
  assert.equal(await selected.evaluate(el => document.activeElement === el), true)
  assert.equal(await shelf.getByLabel('Sort Drive comics').inputValue(), 'reverse')
  assert.equal(await shelf.getByLabel('Drive format').inputValue(), 'cbz')
  assert.equal(await shelf.locator('ul').getAttribute('data-view'), 'grid')
  assert.equal(await star.getAttribute('aria-pressed'), 'true')
  await shelf.locator('[data-item="child"] img').waitFor()
  await shelf.getByRole('button', { name: /Favorites/ }).click()
  await shelf.getByLabel('Drive reading status').selectOption('unread')
  await shelf.getByText('No matching comics.').waitFor()
  await shelf.getByLabel('Drive reading status').selectOption('reading')
  if (env.DRIVE_PREVIEW) await shelf.screenshot({ path: join(env.DRIVE_PREVIEW, 'grid.png') })
  await shelf.getByRole('button', { name: 'Save offline' }).click()
  await shelf.getByText('Offline', { exact: true }).waitFor()
  await page.getByRole('button', { name: /^Read Test/ }).first().click()
  await drivePage(2)
  async function restartOffline() {
    await app.close()
    app = await _electron.launch({
      executablePath: electron, args: ['--user-data-dir=' + profile, resolve('desktop/main.mjs')], timeout: 20000,
    })
    page = await app.firstWindow()
    page.setDefaultTimeout(10000)
    await app.context().setOffline(true)
    await app.evaluate(() => { globalThis.fetch = async () => { throw Error('Offline') } })
    await drivePage(2)
    await page.getByRole('button', { name: 'Back to Library' }).first().click()
    shelf = page.getByRole('region', { name: 'Google Drive comics' })
  }
  if (persistent) await restartOffline()
  else await page.getByRole('button', { name: 'Back to Library' }).first().click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Disconnect' }).click()
  await page.getByText('Disconnected on this device.').waitFor()
  await shelf.waitFor({ state: 'detached' })
  stdout.write('Desktop Drive setup, simulated selection and disconnect passed\n')
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: /^Read Test/ }).first().click()
  await drivePage(2)
  await restartOffline()
  await page.getByRole('button', { name: /^Edit Test/ }).first().click()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Remove download' }).click()
  await page.getByRole('button', { name: /^Read Test/ }).first().waitFor({ state: 'detached' })
  stdout.write('Drive temporary reading, offline save and disconnected restart on page 2 passed\n')
  await page.getByRole('button', { name: 'Settings' }).click()
  assert.equal(await page.getByLabel('Reading mode').inputValue(), 'single')
  await page.getByRole('button', { name: 'Done' }).click()
  const original = join(profile, 'Silver 008.cbz')
  await writeFile(original, cbz)
  const importing = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Import Files' }).click()
  await (await importing).setFiles(original)
  await page.getByRole('button', { name: /^Read Silver/ }).waitFor()
  const repeat = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Import Files' }).click()
  await (await repeat).setFiles(original)
  const legacy = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Import Files' }).click()
  await (await legacy).setFiles({ name: 'Legacy.cbz', mimeType: 'application/zip', buffer: Buffer.from(cbz) })
  const legacyPath = join(profile, 'Legacy.cbz')
  await writeFile(legacyPath, cbz)
  const locate = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /^Locate Legacy/ }).click()
  page.once('dialog', dialog => dialog.accept())
  await (await locate).setFiles(legacyPath)
  await page.waitForFunction(() => [...document.images].some(img => img.alt === 'Page 1 of 1' && img.naturalWidth > 0))
  await page.getByRole('button', { name: 'Back to Library' }).first().click()
  await page.getByRole('button', { name: /^Read Legacy/ }).first().waitFor()
  assert.equal(await page.getByRole('button', { name: /^Read Silver/ }).count(), 1)
  await app.close()
  app = await _electron.launch({
    executablePath: electron, args: ['--user-data-dir=' + profile, resolve('desktop/main.mjs')],
    timeout: 20000,
  })
  page = await app.firstWindow()
  page.setDefaultTimeout(10000)
  await app.context().setOffline(true)
  page.on('request', req => { if (/^https?:/.test(req.url())) remote.push(req.url()) })
  let prompts = 0
  page.on('filechooser', () => { prompts++ })
  await page.getByRole('button', { name: 'Back to Library' }).first().click()
  await page.getByRole('button', { name: /^Read Legacy/ }).first().waitFor()
  await page.getByRole('button', { name: /^Read Silver/ }).click()
  await page.waitForFunction(() => [...document.images].some(img => img.alt === 'Page 1 of 1' && img.naturalWidth > 0))
  assert.equal(prompts, 0)
  assert.equal(await page.evaluate(path => globalThis.desktopComics.read(path), original), null)
  await page.getByRole('button', { name: 'Back to Library' }).first().click()
  stdout.write('Imported CBZ opened after restart without a picker\n')
  await rename(join(nested, 'Original.cbz'), join(nested, 'Moved.cbz'))
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Sync All' }).click()
  await page.getByText('Sync complete', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Open Offline Shelf 2 comics' }).click()
  await page.getByRole('button', { name: 'Read Moved' }).click()
  await page.waitForFunction(() => [...document.images].some(img => img.alt === 'Page 1 of 1' && img.naturalWidth > 0))
  await page.getByRole('button', { name: 'Back to Library' }).first().click()
  assert.equal(prompts, 0)
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Clear imports' }).click()
  await page.getByRole('button', { name: 'Sync All' }).waitFor({ state: 'detached' })
  const links = JSON.parse(await readFile(join(profile, 'comic-links.json'), 'utf8'))
  assert.deepEqual(links.map(([, path]) => path.split(/[\\/]/).pop()).sort(), ['Legacy.cbz', 'Moved.cbz', 'Silver 008.cbz'])
  assert.deepEqual(await readFile(join(nested, 'Moved.cbz')), Buffer.from(cbz))
  stdout.write('Folder restart, rename, read and link cleanup passed\n')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Open comic' }).click()
  await (await chooser).setFiles({ name: 'one.cbz', mimeType: 'application/zip', buffer: Buffer.from(cbz) })
  await page.waitForFunction(() => [...document.images].some(img => img.alt === 'Page 1 of 1' && img.naturalWidth > 0))
  stdout.write('Settings persisted and one.cbz rendered via Open comic\n')
  const fullscreen = page.getByRole('button', { name: 'Fullscreen', exact: true })
  const exit = page.getByRole('button', { name: 'Exit fullscreen', exact: true })
  for (const method of ['button', 'Escape']) {
    await fullscreen.click()
    await exit.waitFor({ timeout: 3000 })
    assert.equal(await page.evaluate(() => document.fullscreenElement === document.documentElement), true)
    assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen()), true)
    if (method === 'button') await exit.click()
    else await page.keyboard.press('Escape')
    await fullscreen.waitFor({ timeout: 3000 })
    assert.equal(await page.evaluate(() => document.fullscreenElement), null)
    assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen()), false)
  }
  stdout.write('Fullscreen toggle and Escape restored the reader window\n')
  const pdf = await page.evaluate(makePdf, 256)
  for (const [name, bytes] of [['two.cbr', cbr], ['three.pdf', pdf]]) {
    const previous = await page.locator('img[alt^="Page "]').first().getAttribute('src')
    await page.evaluate(({ name, data }) => {
      const drop = new DataTransfer()
      drop.items.add(new File([Uint8Array.from(data)], name))
      document.querySelector('main').dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: drop }))
    }, { name, data: typeof bytes === 'string' ? Array.from(bytes, c => c.charCodeAt(0)) : Array.from(bytes) })
    await page.waitForFunction(old => [...document.images].some(img =>
      img.alt.startsWith('Page 1 of ') && img.src !== old && img.naturalWidth > 0), previous)
    stdout.write(name + ' rendered\n')
  }
  assert.deepEqual(remote, [])
  stdout.write('Offline desktop probe passed\n')
} catch (error) {
  const page = app?.windows()[0]
  if (page) stdout.write((await page.locator('body').innerText()).slice(0,500) + '\n')
  throw error
} finally {
  await app?.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 4 })
}
