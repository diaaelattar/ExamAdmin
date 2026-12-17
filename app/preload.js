const { contextBridge, ipcRenderer } = require('electron');
// تخزين على القرص: واجهة متزامنة تشبه localStorage
contextBridge.exposeInMainWorld('desktopStore', {
  getItem: (k) => ipcRenderer.sendSync('ds:get', k),
  setItem: (k, v) => ipcRenderer.sendSync('ds:set', k, String(v)),
  removeItem: (k) => ipcRenderer.sendSync('ds:del', k),
  dir: () => ipcRenderer.sendSync('ds:dir')
});
