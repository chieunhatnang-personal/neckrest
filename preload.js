'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  dismissReminder: () => ipcRenderer.send('dismiss-reminder'),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  getCurrentCycle: () => ipcRenderer.invoke('get-current-cycle'),
  saveSettings: (settings) => ipcRenderer.send('save-settings', settings),
});
