import { contextBridge, ipcRenderer } from 'electron';
import type { AtelieApi } from '../shared/api';

const api: AtelieApi = {
  load: () => ipcRenderer.invoke('data:load'),
  save: (key, value) => ipcRenderer.invoke('data:save', key, value),
  saveNow: (changes) => void ipcRenderer.sendSync('data:save-now', changes),
  addFile: (name, bytes) => ipcRenderer.invoke('files:add', name, bytes),
  openFile: (id) => ipcRenderer.invoke('files:open', id),
  exportText: (name, extension, content) =>
    ipcRenderer.invoke('document:text', name, extension, content),
  exportPdf: (name) => ipcRenderer.invoke('document:pdf', name),
  exportBackup: () => ipcRenderer.invoke('backup:export'),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  changeFolder: () => ipcRenderer.invoke('folder:change'),
  openFolder: () => ipcRenderer.invoke('folder:open'),
  ollamaChat: (request) => ipcRenderer.invoke('ollama:chat', request),
  ollamaCancel: () => ipcRenderer.invoke('ollama:cancel'),
  ollamaModels: (host) => ipcRenderer.invoke('ollama:models', host),
};

contextBridge.exposeInMainWorld('atelie', api);
