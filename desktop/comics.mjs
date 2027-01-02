import { BrowserWindow, dialog, ipcMain } from 'electron'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { open, opendir, realpath, stat } from 'node:fs/promises'
import { basename, isAbsolute, join } from 'node:path'

function trusted(event) {
  return event.senderFrame && event.senderFrame === event.sender.mainFrame &&
    event.senderFrame.url === 'panelverse://reader/index.html'
}

const supported = /\.(cbz|cbr|pdf)$/i

// Yield even ignored entries so a tree with few comics can still be cancelled.
async function* walk(dir, prefix = '') {
  try {
    if (await realpath(dir) !== dir) throw Error()
    for await (const entry of await opendir(dir)) {
      const path = join(dir, entry.name)
      const relative = prefix + entry.name
      if (entry.isDirectory()) {
        yield null
        yield* walk(path, relative + '/')
      } else if (entry.isFile() && supported.test(entry.name)) {
        try {
          if (await realpath(path) !== path) throw Error()
          const info = await stat(path)
          if (!info.isFile()) throw Error()
          yield { path, relative, name: entry.name, size: info.size, lastModified: Math.trunc(info.mtimeMs) }
        } catch { yield { relative, error: 'Cannot read this comic.' } }
      } else yield null
    }
  } catch { yield { relative: prefix, error: 'Folder unavailable. Choose Reconnect to restore access.' } }
}

export function registerComics(profile) {
  const registry = join(profile, 'comic-links.json')
  const paths = new Map(existsSync(registry) ? JSON.parse(readFileSync(registry, 'utf8')) : [])
  const ids = new Map([...paths].map(([id, path]) => [(id.startsWith('folder:') ? 'folder:' : '') + path, id]))
  const scans = new Map()
  function persist() {
    writeFileSync(registry + '.tmp', JSON.stringify([...paths]), { mode: 0o600 })
    renameSync(registry + '.tmp', registry)
  }
  function remember(path, folder = false) {
    const prefix = folder ? 'folder:' : ''
    if (ids.has(prefix + path)) return ids.get(prefix + path)
    const id = prefix + randomUUID()
    paths.set(id, path)
    ids.set(prefix + path, id)
    return id
  }

  ipcMain.handle('folder:choose', async event => {
    if (!trusted(event)) return null
    const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
      title: 'Choose a comic folder', properties: ['openDirectory'],
    })
    if (result.canceled || !trusted(event)) return null
    try {
      const path = await realpath(result.filePaths[0])
      if (!(await stat(path)).isDirectory()) throw Error()
      const desktopFolder = remember(path, true)
      persist()
      return { desktopFolder, name: basename(path) || 'Comics' }
    } catch { throw Error('Cannot access the selected folder.') }
  })

  ipcMain.handle('folder:start', (event, id) => {
    if (!trusted(event) || !paths.has(id) || !id.startsWith('folder:') || scans.has(event.sender)) return null
    const token = randomUUID()
    const iterator = walk(paths.get(id))
    const close = () => {
      scans.delete(event.sender)
      event.sender.off('destroyed', close)
      event.sender.off('did-start-loading', close)
      return iterator.return()
    }
    event.sender.once('destroyed', close)
    event.sender.once('did-start-loading', close)
    scans.set(event.sender, { iterator, token, close })
    return token
  })

  ipcMain.handle('folder:next', async (event, token) => {
    const scan = scans.get(event.sender)
    if (!trusted(event) || !scan || scan.token !== token || scan.reading) return null
    scan.reading = true
    try {
      const entries = []
      let done = false
      const before = paths.size
      for (let i = 0; i < 64; i++) {
        const step = await scan.iterator.next()
        if (step.done) { done = true; break }
        if (!step.value) continue
        const { path, ...metadata } = step.value
        entries.push(path ? { ...metadata, desktopId: remember(path) } : metadata)
      }
      if (paths.size !== before) persist()
      return { entries, done }
    } catch { throw Error('Could not index this folder.') }
    finally { scan.reading = false }
  })

  ipcMain.handle('folder:stop', async (event, token) => {
    const scan = scans.get(event.sender)
    if (trusted(event) && scan && scan.token === token) await scan.close()
  })

  ipcMain.handle('comic:retain', (event, references) => {
    if (!trusted(event) || scans.size || !Array.isArray(references)) return
    const keep = new Set(references)
    for (const [id, path] of paths) {
      if (keep.has(id)) continue
      paths.delete(id)
      ids.delete((id.startsWith('folder:') ? 'folder:' : '') + path)
    }
    persist()
  })

  ipcMain.handle('comic:link', async (event, selected) => {
    if (!trusted(event) || typeof selected !== 'string' || !isAbsolute(selected)) return null
    try {
      const path = await realpath(selected)
      if (!supported.test(path) || !(await stat(path)).isFile()) return null
      const id = remember(path)
      persist()
      return id
    } catch {
      return null
    }
  })

  ipcMain.handle('comic:read', async (event, id, offset) => {
    const path = trusted(event) && paths.get(id)
    if (!path || id.startsWith('folder:') || !Number.isSafeInteger(offset) || offset < 0) return null
    try {
      if (await realpath(path) !== path) return null
      const file = await open(path, 'r')
      try {
        const info = await file.stat()
        if (!info.isFile() || offset > info.size) return null
        // Keep large archives below the IPC message limit.
        const bytes = new Uint8Array(Math.min(info.size - offset, 4 * 1024 * 1024))
        const { bytesRead } = await file.read(bytes, 0, bytes.length, offset)
        if (bytesRead !== bytes.length) return null
        return { name: basename(path), size: info.size, lastModified: Math.trunc(info.mtimeMs), bytes }
      } finally { await file.close() }
    } catch {
      return null
    }
  })
}
