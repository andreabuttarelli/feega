import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { Alert } from '../../../inspect/src/host/ai/agent-alert';
import type { ReportSummary } from '../../../inspect/src/host/report-nudge';
import { hearClicks } from './clicks-heard';
import { Channel } from './types';
import type { DeskAct, DeskState, DeskSummary } from '../../../inspect/src/webview/project-menu';

hearClicks(window, { clicked: (click) => ipcRenderer.send(Channel.ClickHeard, click) });

contextBridge.exposeInMainWorld('feegaDesktop', {
  ownsRail: true,
  pathOf: (file: File): string => webUtils.getPathForFile(file),
  show: (alert: Alert): Promise<void> => ipcRenderer.invoke(Channel.Alert, alert),
  clear: (chat: string) => void ipcRenderer.invoke(Channel.AlertClear, chat),
  report: (summary: ReportSummary) => void ipcRenderer.invoke(Channel.Report, summary),
  capturePage: (ask: { url: string; width: number; height: number; scale: number }): Promise<string | null> => ipcRenderer.invoke(Channel.CapturePage, ask),
  snapPage: (ask: { url: string; width: number; height: number; scale: number; maxHeight: number; messages: object[] }): Promise<{ png: string; height: number; capped: boolean } | null> => ipcRenderer.invoke(Channel.CapturePageSnap, ask),
  savePng: (ask: { name: string; png: string }): Promise<string | null> => ipcRenderer.invoke(Channel.SavePng, ask),
  reveal: (file: string) => void ipcRenderer.invoke(Channel.RevealFile, file),
  openSettings: () => void ipcRenderer.send(Channel.OpenSettings),
  views: (state: { tabs: { id: string; title: string; closable: boolean }[]; active: string }) => void ipcRenderer.send(Channel.Views, state),
  immersive: (on: boolean) => void ipcRenderer.send(Channel.Immersive, on),
  playing: (on: boolean) => void ipcRenderer.send(Channel.Playing, on),
  desk: {
    state: (): Promise<DeskState> => ipcRenderer.invoke(Channel.Desk),
    onState: (handle: (state: DeskState) => void) => void ipcRenderer.on(Channel.Desk, (_event, state: DeskState) => handle(state)),
    act: (act: DeskAct, key?: string) => void ipcRenderer.invoke(Channel.DeskAct, act, key),
    summary: (summary: DeskSummary) => void ipcRenderer.send(Channel.DeskSummary, summary),
    takeAsks: (): Promise<string[]> => ipcRenderer.invoke(Channel.TakeAsks),
    onAsk: (handle: (text: string) => void) => void ipcRenderer.on(Channel.PushAsk, (_event, text: string) => handle(text))
  },
  firstChat: (): FirstChat | null => ipcRenderer.sendSync(Channel.FirstChat),
  onShow: (handle: (id: string) => void) => void ipcRenderer.on(Channel.ShowView, (_event, id: string) => handle(id)),
  onClose: (handle: (id: string) => void) => void ipcRenderer.on(Channel.CloseView, (_event, id: string) => handle(id)),
  onOpen: (handle: (chat: string) => void) => void ipcRenderer.on(Channel.OpenChat, (_event, chat: string) => handle(chat))
});
