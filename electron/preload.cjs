const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gestion', {
  appeler: (nom, params) => ipcRenderer.invoke('api', nom, params),
});
