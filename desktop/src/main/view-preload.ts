import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { Alert } from '../../../inspect/src/host/ai/agent-alert';
import type { ReportSummary } from '../../../inspect/src/host/report-nudge';
import { hearClicks } from './clicks-heard';
import { hearFolderDrops } from './folder-drop';
import { SettingKey } from '../../../inspect/src/settings';
import { Channel, Link, type Preferences } from './types';
import type { CarriedDraft } from '../../../inspect/src/webview/carried-draft';
import type { HomeBridge, Landing, Line } from '../../../inspect/src/webview/home/home-bridge';
import type { DeskAct, DeskState, DeskSummary, DeskTabAsk, DeskTabs } from '../../../inspect/src/webview/project-menu';

hearClicks(window, { clicked: (click) => ipcRenderer.send(Channel.ClickHeard, click) });

window.addEventListener('DOMContentLoaded', () => {
  document.documentElement.dataset.platform = process.platform;
});

const pathOf = (file: File): string => webUtils.getPathForFile(file);

const opensFolder = hearFolderDrops(window, { pathOf, open: (paths) => ipcRenderer.send(Channel.FoldersDropped, paths) });

const on = <T>(channel: Channel, handle: (value: T) => void): void => void ipcRenderer.on(channel, (_event, value) => handle(value as T));

const home: HomeBridge = {
  landing: (): Landing => ipcRenderer.sendSync(Channel.Landing),
  onArrival: (handle) => on(Channel.Arrival, handle),
  arrived: () => ipcRenderer.send(Channel.Arrived),
  state: () => ipcRenderer.invoke(Channel.HomeState),
  onState: (handle) => on(Channel.HomeState, handle),
  open: (dir: string, lines: Line[], follow: string) => ipcRenderer.invoke(Channel.OpenDir, dir, follow, lines),
  pickFolder: (lines) => ipcRenderer.invoke(Channel.PickFolder, lines),
  switchTo: (key, follow) => void ipcRenderer.invoke(Channel.QueueAsk, key, follow).then(() => ipcRenderer.invoke(Channel.Activate, key)),
  forget: (dir) => void ipcRenderer.invoke(Channel.ForgetRecent, dir),
  ask: (text, brief) => ipcRenderer.invoke(Channel.AskAgent, brief, text),
  chooseAgent: (id) => void ipcRenderer.invoke(Channel.ChooseAgent, id),
  voice: (ask) => void ipcRenderer.invoke(Channel.HomeVoice, ask),
  onVoice: (handle) => on(Channel.HomeVoice, handle),
  signInAgent: () => ipcRenderer.invoke(Channel.SignInAgent),
  signIn: () => void ipcRenderer.invoke(Channel.SignIn),
  cloud: () => void ipcRenderer.invoke(Channel.OpenLink, Link.Studios),
  settings: () => void ipcRenderer.send(Channel.OpenSettings),
  checkUpdates: () => void ipcRenderer.invoke(Channel.CheckUpdates),
  threadNow: (lines) => void ipcRenderer.invoke(Channel.ThreadNow, lines),
  onProduct: (handle) => on(Channel.HomeProduct, handle),
  product: {
    agents: () => ipcRenderer.invoke(Channel.NewProjectAgents),
    make: (id, request, round, slots) => ipcRenderer.invoke(Channel.NewProjectMake, id, request, round, slots),
    change: (id, look, words, slot) => ipcRenderer.invoke(Channel.NewProjectChange, id, look, words, slot),
    build: (id, plan) => ipcRenderer.invoke(Channel.NewProjectBuild, id, plan),
    cancel: (id) => ipcRenderer.invoke(Channel.NewProjectCancel, id),
    onEvent: (listener) => on(Channel.NewProjectEvent, listener),
    designRead: (file) => ipcRenderer.invoke(Channel.DesignRead, file),
    designConnect: () => ipcRenderer.invoke(Channel.DesignConnect),
    pickParent: () => ipcRenderer.invoke(Channel.PickParent),
    holdNewAsk: (text) => void ipcRenderer.invoke(Channel.HoldNewAsk, text)
  },
  onFlush: (handle) => on(Channel.FlushWork, handle),
  flushed: () => ipcRenderer.send(Channel.FlushWork),
  fills: (on) => ipcRenderer.send(Channel.HomeFills, on),
  keepStage: (key, spots) => ipcRenderer.send(Channel.KeepStage, key, spots)
};

contextBridge.exposeInMainWorld('feegaDesktop', {
  home,
  stretchesPages: true,
  usage: (percent) => ipcRenderer.send(Channel.Usage, percent),
  onLogoMenu: (handle) => on(Channel.LogoMenu, handle),
  onPhoneMenu: (handle) => on(Channel.PhoneMenu, handle),
  pathOf,
  opensFolder,
  show: (alert: Alert): Promise<void> => ipcRenderer.invoke(Channel.Alert, alert),
  clear: (chat: string) => void ipcRenderer.invoke(Channel.AlertClear, chat),
  report: (summary: ReportSummary) => void ipcRenderer.invoke(Channel.Report, summary),
  capturePage: (ask: { url: string; width: number; height: number; scale: number }): Promise<string | null> => ipcRenderer.invoke(Channel.CapturePage, ask),
  snapPage: (ask: { url: string; width: number; height: number; scale: number; maxHeight: number; messages: object[] }): Promise<{ png: string; height: number; capped: boolean } | null> => ipcRenderer.invoke(Channel.CapturePageSnap, ask),
  savePng: (ask: { name: string; png: string }): Promise<string | null> => ipcRenderer.invoke(Channel.SavePng, ask),
  saveFile: (ask: { name: string; data: string; mimeType?: string }): Promise<{ ok: true; file: string } | { ok: false; cancelled?: boolean; reason?: string }> => ipcRenderer.invoke(Channel.SaveFile, ask),
  reveal: (file: string) => void ipcRenderer.invoke(Channel.RevealFile, file),
  onSettings: (handle: () => void) => on(Channel.ShowSettings, handle),
  preferences: {
    read: (): Promise<Preferences> => ipcRenderer.invoke(Channel.Preferences),
    write: (change: Partial<Preferences>): Promise<Preferences> => ipcRenderer.invoke(Channel.SetPreferences, change).then(() => ipcRenderer.invoke(Channel.Preferences)),
    relayout: (layout: string): Promise<void> => ipcRenderer.invoke(Channel.SetEditorSetting, SettingKey.Layout, layout)
  },
  views: (state: DeskTabs) => void ipcRenderer.send(Channel.Views, state),
  immersive: (on: boolean) => void ipcRenderer.send(Channel.Immersive, on),
  playing: (on: boolean) => void ipcRenderer.send(Channel.Playing, on),
  desk: {
    state: (): Promise<DeskState> => ipcRenderer.invoke(Channel.Desk),
    onState: (handle: (state: DeskState) => void) => void ipcRenderer.on(Channel.Desk, (_event, state: DeskState) => handle(state)),
    act: (act: DeskAct, key?: string, chat?: string, tab?: string) => void ipcRenderer.invoke(Channel.DeskAct, act, key, chat, tab),
    summary: (summary: DeskSummary) => void ipcRenderer.send(Channel.DeskSummary, summary),
    takeAsks: (): Promise<string[]> => ipcRenderer.invoke(Channel.TakeAsks),
    takeChat: (): Promise<string | null> => ipcRenderer.invoke(Channel.TakeChat),
    onAsk: (handle: (text: string) => void) => void ipcRenderer.on(Channel.PushAsk, (_event, text: string) => handle(text)),
    onChat: (handle: (chat: string) => void) => void ipcRenderer.on(Channel.OpenChat, (_event, chat: string) => handle(chat)),
    onShowTab: (handle: (tab: string) => void) => void ipcRenderer.on(Channel.DeskShowTab, (_event, tab: string) => handle(tab)),
    onCloseTab: (handle: (tab: string) => void) => void ipcRenderer.on(Channel.DeskCloseTab, (_event, tab: string) => handle(tab)),
    onProjectMenu: (handle: (part: string | null) => void) => void ipcRenderer.on(Channel.DeskProjectMenu, (_event, part: string | null) => handle(part)),
    onInbox: (handle: (ask: string) => void) => void ipcRenderer.on(Channel.DeskInbox, (_event, ask: string) => handle(ask)),
    onAddChat: (handle: (chat: string) => void) => void ipcRenderer.on(Channel.DeskAddChat, (_event, chat: string) => handle(chat)),
    takeTab: (): Promise<DeskTabAsk[]> => ipcRenderer.invoke(Channel.TakeTab)
  },
  place: {
    toHome: (draft: CarriedDraft): Promise<boolean> => ipcRenderer.invoke(Channel.PlaceHome, draft),
    toProject: (key: string, draft: CarriedDraft): Promise<boolean> => ipcRenderer.invoke(Channel.PlaceProject, key, draft),
    toFolder: (draft: CarriedDraft): Promise<boolean> => ipcRenderer.invoke(Channel.PlaceFolder, draft),
    take: (): Promise<CarriedDraft | null> => ipcRenderer.invoke(Channel.PlaceTake),
    on: (handle: (draft: CarriedDraft) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, draft: CarriedDraft) => handle(draft);
      ipcRenderer.on(Channel.PlaceCarry, listener);

      return () => ipcRenderer.removeListener(Channel.PlaceCarry, listener);
    },
    url: (url: string) => void ipcRenderer.invoke(Channel.OpenUrl, url)
  },
  onShow: (handle: (id: string) => void) => void ipcRenderer.on(Channel.ShowView, (_event, id: string) => handle(id)),
  onClose: (handle: (id: string) => void) => void ipcRenderer.on(Channel.CloseView, (_event, id: string) => handle(id)),
  onOpen: (handle: (chat: string) => void) => void ipcRenderer.on(Channel.OpenChat, (_event, chat: string) => handle(chat))
});
