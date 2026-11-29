const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mijnMac', { toon: () => ipcRenderer.send('toon') });
