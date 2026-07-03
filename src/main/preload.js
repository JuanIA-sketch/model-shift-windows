const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('modelShift', {
  onPtyData: (callback) => {
    ipcRenderer.on('pty:data', (_event, data) => callback(data));
  },
  sendInput: (data) => ipcRenderer.send('pty:input', data),
  resize: (cols, rows) => ipcRenderer.send('pty:resize', cols, rows),
  shiftGear: (positionKey) => ipcRenderer.send('shift:gear', positionKey),
  onShiftApplied: (callback) => {
    ipcRenderer.on('shift:applied', (_event, positionKey, written) => callback(positionKey, written));
  },
  getModelMap: () => ipcRenderer.invoke('app:get-model-map'),
  isClaudeInstalled: () => ipcRenderer.invoke('app:claude-installed'),
});
