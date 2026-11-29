const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mijnMac', {
  toon: () => ipcRenderer.send('toon'),
  aantal: n => ipcRenderer.send('aantal', Number(n) || 0),
  opCmdZ: f => ipcRenderer.on('cmdz', () => f())
});
