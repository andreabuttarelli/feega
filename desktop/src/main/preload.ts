import { contextBridge, ipcRenderer } from 'electron';
import { Channel, type Link, type Preferences, type ShellState } from './types';
import type { SettingKey, SettingValue } from '../../../inspect/src/settings';
import type { MenuState } from './menu-layer';
import type { NewProjectAsk } from './project-creator';
import type { TeamRequest } from './team-api';
import type { SignInProvider } from '../../../inspect/src/messages';
import type { AcpAgent } from '../../../inspect/src/host/ai/acp-agents';

window.addEventListener('DOMContentLoaded', () => {
  document.documentElement.dataset.platform = process.platform;
});

const call = (channel: Channel, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('feega', {
  platform: process.platform,
  state: (): Promise<ShellState> => call(Channel.GetState),
  signIn: (provider?: SignInProvider) => call(Channel.SignIn, provider),
  cancelSignIn: () => call(Channel.CancelSignIn),
  signOut: () => call(Channel.SignOut),
  skip: () => call(Channel.Skip),
  pickFolder: () => call(Channel.PickFolder),
  openDir: (dir: string) => call(Channel.OpenDir, dir),
  closeTab: (id: string) => call(Channel.CloseTab, id),
  chooseApp: (id: string, app: string) => call(Channel.ChooseApp, id, app),
  retryTab: (id: string) => call(Channel.RetryTab, id),
  activate: (id: string | null) => call(Channel.Activate, id),
  pickView: (id: string, view: string) => call(Channel.PickView, id, view),
  dropView: (id: string, view: string) => call(Channel.DropView, id, view),
  setEditorSetting: (key: SettingKey, value: SettingValue) => call(Channel.SetEditorSetting, key, value),
  setPreferences: (change: Partial<Preferences>) => call(Channel.SetPreferences, change),
  openLink: (link: Link) => call(Channel.OpenLink, link),
  overlay: (open: boolean) => call(Channel.Overlay, open),
  menu: (state: MenuState) => call(Channel.Menu, state),
  openSettings: () => ipcRenderer.send(Channel.OpenSettings),
  checkUpdates: () => call(Channel.CheckUpdates),
  installUpdate: () => call(Channel.InstallUpdate),
  quit: () => call(Channel.Quit),
  checkNode: () => call(Channel.CheckNode),
  pickParent: (): Promise<string | null> => call(Channel.PickParent),
  createProject: (ask: Omit<NewProjectAsk, 'parent'> & { parent: string }) => call(Channel.CreateProject, ask),
  migrateSite: (ask: { url: string; parent: string }) => call(Channel.MigrateSite, ask),
  dismissInvite: () => call(Channel.DismissInvite),
  clearProject: () => call(Channel.ClearProject),
  finishOnboarding: () => call(Channel.FinishOnboarding),
  replayOnboarding: () => call(Channel.ReplayOnboarding),
  detectAgents: (): Promise<AcpAgent[]> => call(Channel.DetectAgents),
  refreshProjects: () => call(Channel.RefreshProjects),
  openInBrowser: (projectId: string) => call(Channel.OpenInBrowser, projectId),
  chooseTeam: (id: string) => call(Channel.ChooseTeam, id),
  manageTeam: () => call(Channel.ManageTeam),
  teamOp: (request: TeamRequest) => call(Channel.TeamOp, request),
  createTeam: (name: string) => call(Channel.CreateTeam, name),
  acceptInvite: (token: string) => call(Channel.AcceptInvite, token),
  cloneProject: (projectId: string) => call(Channel.CloneProject, projectId),
  copy: (text: string) => call(Channel.Copy, text),
  openUrl: (url: string) => call(Channel.OpenUrl, url),
  onSettings: (listener: () => void) => ipcRenderer.on(Channel.ShowSettings, () => listener()),
  onState: (listener: (state: ShellState) => void) => ipcRenderer.on(Channel.State, (_event, state) => listener(state))
});
