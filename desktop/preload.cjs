// Sandboxed Electron preloads use the restricted CommonJS loader.
// eslint-disable-next-line @typescript-eslint/no-require-imports, no-undef
const { contextBridge, ipcRenderer, webUtils } = require('electron')

contextBridge.exposeInMainWorld('driveThumbnail', target => ipcRenderer.invoke('drive:thumbnail', target))
contextBridge.exposeInMainWorld('drivePull', target => ipcRenderer.invoke('drive:pull', target))
contextBridge.exposeInMainWorld('driveAccount', (action, option) =>
  ipcRenderer.invoke('drive:account', action, option))

// Only a disk-backed File supplied by Chromium can authorize a new path.
contextBridge.exposeInMainWorld('desktopComics', {
  chooseFolder: () => ipcRenderer.invoke('folder:choose'),
  start: id => ipcRenderer.invoke('folder:start', id),
  next: token => ipcRenderer.invoke('folder:next', token),
  stop: token => ipcRenderer.invoke('folder:stop', token),
  retain: ids => ipcRenderer.invoke('comic:retain', ids),
  link(file) {
    const path = webUtils.getPathForFile(file)
    return path ? ipcRenderer.invoke('comic:link', path) : null
  },
  read(id, offset = 0) {
    return ipcRenderer.invoke('comic:read', id, offset)
  },
})
