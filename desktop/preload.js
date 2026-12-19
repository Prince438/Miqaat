// The small set of things the dashboard may ask the Windows app to do.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('shell', {
  toggleFullscreen: () => ipcRenderer.send('win:fullscreen'),
  leaveFullscreen: () => ipcRenderer.send('win:leave'),
  getPrefs: () => ipcRenderer.invoke('prefs:get'),
  setPrefs: p => ipcRenderer.invoke('prefs:set', p),
  quit: () => ipcRenderer.send('app:quit'),
  version: () => ipcRenderer.invoke('app:version'),
  screens: () => ipcRenderer.invoke('screens:list'),
  setScreen: ids => ipcRenderer.invoke('screens:set', ids),
  updates: {
    check: () => ipcRenderer.invoke('upd:check'),
    auto: () => ipcRenderer.send('upd:auto'),
    download: () => ipcRenderer.invoke('upd:download'),
    install: () => ipcRenderer.send('upd:install'),
    on: cb => ipcRenderer.on('upd', (e, d) => cb(d)),
  },
  posters: {
    add: bytes => ipcRenderer.invoke('posters:add', bytes),
    remove: id => ipcRenderer.invoke('posters:remove', id),
    prune: keep => ipcRenderer.invoke('posters:prune', keep),
  },
  remote: {
    info: () => ipcRenderer.invoke('remote:info'),
    set: on => ipcRenderer.invoke('remote:set', on),
    newPin: () => ipcRenderer.invoke('remote:newpin'),
    onSettings: cb => ipcRenderer.on('remote:settings', (e, s) => cb(s)),
  },
});
