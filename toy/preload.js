const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('pip', {
  ask: (text, approve) => ipcRenderer.invoke('ask', text, approve),
  summon: () => ipcRenderer.send('summon'),
  close: () => ipcRenderer.send('close'),
  quit: () => ipcRenderer.send('quit'),
  engaged: () => ipcRenderer.send('engaged'),
  drag: (dx, dy) => ipcRenderer.send('drag', dx, dy),
  drop: () => ipcRenderer.send('drop'),
  roam: () => ipcRenderer.send('roam'),
  model: () => ipcRenderer.invoke('model'),
  clips: () => ipcRenderer.invoke('clips'),
  name: () => ipcRenderer.invoke('name'),
  shot: tag => ipcRenderer.send('shot', tag),
  onState: cb => ipcRenderer.on('state', (_e, state) => cb(state)),
  onSay: cb => ipcRenderer.on('say', (_e, text) => cb(text)),
})
