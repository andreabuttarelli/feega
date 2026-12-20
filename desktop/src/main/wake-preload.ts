import { contextBridge, ipcRenderer } from 'electron';
import type { Change } from '../../../inspect/src/host/wake/settings';

contextBridge.exposeInMainWorld('feegaWake', {
  read: () => ipcRenderer.invoke('wake:read'),
  change: (edit: Change) => ipcRenderer.invoke('wake:change', edit)
});
