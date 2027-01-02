import { app, BrowserWindow, protocol, session } from 'electron'
import { join } from 'node:path'
import process from 'node:process'
import { registerComics } from './comics.mjs'
import { registerDrive } from './drive-ipc.mjs'

const readerUrl = 'panelverse://reader/index.html'

function allowFullscreen(contents, permission, details) {
  return permission === 'fullscreen' && details.isMainFrame &&
    contents?.getURL() === readerUrl && details.requestingUrl === readerUrl
}

app.setName('Panel Verse')
if (!app.commandLine.hasSwitch('user-data-dir')) {
  app.setPath('userData', join(app.getPath('appData'), 'Panel Verse'))
}
app.enableSandbox()
protocol.registerSchemesAsPrivileged([{
  scheme: 'panelverse', privileges: { standard: true, secure: true, supportFetchAPI: true },
}])

function openReader() {
  const window = new BrowserWindow({
    width: 1200, height: 820, minWidth: 360, minHeight: 480,
    backgroundColor: '#151518', autoHideMenuBar: true,
    webPreferences: {
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      preload: join(import.meta.dirname, 'preload.cjs'),
    },
  })
  window.removeMenu()
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', event => event.preventDefault())
  void window.loadURL(readerUrl)
}

app.whenReady().then(() => {
  registerComics(app.getPath('userData'))
  registerDrive(readerUrl)
  protocol.registerSource('panelverse', {
    routes: [{
      match: { host: 'reader', path: '/' },
      source: {
        type: 'directory', root: join(import.meta.dirname, 'dist'),
        headers: {
          'Content-Security-Policy': "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' blob: data:; worker-src 'self'; connect-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'",
        },
      },
    }],
  })
  const profile = session.defaultSession
  profile.setPermissionRequestHandler((contents, permission, respond, details) =>
    respond(allowFullscreen(contents, permission, details)))
  profile.setPermissionCheckHandler((contents, permission, _origin, details) =>
    allowFullscreen(contents, permission, details))
  profile.webRequest.onBeforeRequest(({ url }, respond) => {
    respond({ cancel: !/^(panelverse:\/\/reader\/|blob:panelverse:\/\/reader\/|data:)/.test(url) })
  })
  openReader()
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) openReader()
  })
})
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
