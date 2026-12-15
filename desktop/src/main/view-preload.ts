import { contextBridge, ipcRenderer } from 'electron';
import type { Alert } from '../../../inspect/src/host/ai/agent-alert';
import type { ReportSummary } from '../../../inspect/src/host/report-nudge';
import { Channel } from './types';

contextBridge.exposeInMainWorld('feegaDesktop', {
  show: (alert: Alert): Promise<void> => ipcRenderer.invoke(Channel.Alert, alert),
  clear: (chat: string) => void ipcRenderer.invoke(Channel.AlertClear, chat),
  report: (summary: ReportSummary) => void ipcRenderer.invoke(Channel.Report, summary),
  openSettings: () => void ipcRenderer.send(Channel.OpenSettings),
  views: (state: { tabs: { id: string; title: string; closable: boolean }[]; active: string }) => void ipcRenderer.send(Channel.Views, state),
  onShow: (handle: (id: string) => void) => void ipcRenderer.on(Channel.ShowView, (_event, id: string) => handle(id)),
  onClose: (handle: (id: string) => void) => void ipcRenderer.on(Channel.CloseView, (_event, id: string) => handle(id)),
  onReplayOnboarding: (handle: () => void) => void ipcRenderer.on(Channel.ShowOnboarding, () => handle()),
  onOpen: (handle: (chat: string) => void) => void ipcRenderer.on(Channel.OpenChat, (_event, chat: string) => handle(chat))
});
