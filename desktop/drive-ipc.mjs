import { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } from 'electron'
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { driveAccount } from './drive.mjs'

function writePrivate(path, data) {
  writeFileSync(path + '.tmp', data, { mode: 0o600 })
  renameSync(path + '.tmp', path)
}

function readClient(path) {
  try {
    const { client_id, client_secret } = JSON.parse(readFileSync(path, 'utf8')).installed
    if (typeof client_id !== 'string' || !/^[\w-]+\.apps\.googleusercontent\.com$/.test(client_id)) return
    return { client_id, ...(typeof client_secret === 'string' && { client_secret }) }
  } catch { return undefined }
}

function tokenVault(path, client) {
  function available() {
    return safeStorage.isEncryptionAvailable() &&
      (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text')
  }
  function clear() { rmSync(path, { force: true }) }
  return {
    available, clear,
    load() {
      if (!client || !available() || !existsSync(path)) return
      try {
        const saved = JSON.parse(safeStorage.decryptString(readFileSync(path)))
        if (saved.client === client.client_id && saved.refresh && saved.key && Array.isArray(saved.ids)) return saved
      } catch { return undefined }
    },
    save({ key, name, ids, refresh, selection, fullScan }) {
      if (!refresh || !available()) return clear()
      writePrivate(path, safeStorage.encryptString(JSON.stringify({ client: client.client_id, key, name, ids, refresh, selection, fullScan })))
    },
  }
}

export function registerDrive(readerUrl) {
  const profile = app.getPath('userData')
  const config = join(profile, 'drive-client.json')
  function create(client) {
    return driveAccount({
      client, vault: tokenVault(join(profile, 'drive-session.bin'), client),
      launch: url => shell.openExternal(url),
      async confirmSwitch(previous, next) {
        const result = await dialog.showMessageBox({
          type: 'question', message: `Switch Drive accounts from ${previous} to ${next}?`,
          detail: 'This replaces the current selection on this device.',
          buttons: ['Cancel', 'Switch account'], defaultId: 0, cancelId: 0,
        })
        return result.response === 1
      },
    })
  }
  let account = create(readClient(config))
  const cancel = () => { void account.run('cancel') }
  app.on('before-quit', cancel)
  app.on('browser-window-created', (_, window) => {
    window.webContents.on('did-start-loading', cancel)
    window.webContents.on('render-process-gone', cancel)
    window.webContents.on('destroyed', cancel)
  })
  ipcMain.handle('drive:thumbnail', async (event, target) => {
    if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== readerUrl) return null
    try { return await account.thumbnail(target) } catch { return null }
  })
  ipcMain.handle('drive:pull', async (event, target) => {
    if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== readerUrl) return null
    try { return await account.pull(target) }
    catch { return { error: 'Could not read this comic.' } }
  })
  ipcMain.handle('drive:account', async (event, action, option) => {
    if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== readerUrl ||
        !['status', 'setup', 'connect', 'scan', 'check', 'refresh', 'cancel', 'disconnect'].includes(action)) return null
    try {
      if (action === 'setup') {
        const status = await account.run('status')
        if (status.name) return status
        const selection = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
          title: 'Select the Google Desktop OAuth client JSON', properties: ['openFile'],
          filters: [{ name: 'Google client', extensions: ['json'] }],
        })
        if (selection.canceled) return status
        const client = readClient(selection.filePaths[0])
        if (!client) return { ...status, message: 'Choose a Google Desktop app client JSON.' }
        writePrivate(config, JSON.stringify({ installed: client }))
        account = create(client)
        return account.run('status')
      }
      return await account.run(action, option === true)
    } catch { throw Error('Could not update Drive settings on this device.') }
  })
}
