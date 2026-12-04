const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('deviceLab', {
  readDesign: () => ipcRenderer.invoke('design:read'),
  saveDesign: (design) => ipcRenderer.invoke('design:save', design),
  revealDesign: () => ipcRenderer.invoke('design:reveal'),
  generateModel: (design) => ipcRenderer.invoke('model:generate', design),
  onDesignChanged: (callback) => {
    ipcRenderer.on('design:changed', (_, message) => callback(message));
  },
});
