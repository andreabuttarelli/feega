import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { hearFolderDrops } from './folder-drop';
import { Channel, type Link, type Preferences, type ShellState } from './types';
import type { SettingKey, SettingValue } from '../../../inspect/src/settings';
import type { MenuState } from './menu-layer';
import type { NewProjectAsk } from './project-creator';
import type { TeamRequest } from './team-api';
import type { SignInProvider } from '../../../inspect/src/messages';
import type { AcpAgent } from '../../../inspect/src/host/ai/acp-agents';
import type { BuildPlan, BuildResult, DetectedAgent, Look, LookRequest } from '../../../packages/home-ui/src/new-project/model';
import type { NewProjectPush } from './new-project/ipc';

window.addEventListener('DOMContentLoaded', () => {
  document.documentElement.dataset.platform = process.platform;
});

const call = (channel: Channel, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args);

hearFolderDrops(window, { pathOf: (file) => webUtils.getPathForFile(file), open: (paths) => ipcRenderer.send(Channel.FoldersDropped, paths) });

contextBridge.exposeInMainWorld('feega', {
  platform: process.platform,
  state: (): Promise<ShellState> => call(Channel.GetState),
  signIn: (provider?: SignInProvider) => call(Channel.SignIn, provider),
  cancelSignIn: () => call(Channel.CancelSignIn),
  signOut: () => call(Channel.SignOut),
  skip: () => call(Channel.Skip),
  pickFolder: () => call(Channel.PickFolder),
  openDir: (dir: string, follow?: string, lines?: unknown) => call(Channel.OpenDir, dir, follow, lines),
  closeTab: (id: string) => call(Channel.CloseTab, id),
  retryTab: (id: string) => call(Channel.RetryTab, id),
  activate: (id: string | null) => call(Channel.Activate, id),
  pickView: (id: string, view: string) => call(Channel.PickView, id, view),
  dropView: (id: string, view: string) => call(Channel.DropView, id, view),
  setEditorSetting: (key: SettingKey, value: SettingValue) => call(Channel.SetEditorSetting, key, value),
  setPreferences: (change: Partial<Preferences>) => call(Channel.SetPreferences, change),
  openLink: (link: Link) => call(Channel.OpenLink, link),
  overlay: (open: boolean) => call(Channel.Overlay, open),
  menu: (state: MenuState) => call(Channel.Menu, state),
  logoMenu: () => call(Channel.LogoMenu),
  phoneMenu: () => call(Channel.PhoneMenu),
  openSettings: () => ipcRenderer.send(Channel.OpenSettings),
  checkUpdates: () => call(Channel.CheckUpdates),
  installUpdate: () => call(Channel.InstallUpdate),
  quit: () => call(Channel.Quit),
  checkNode: () => call(Channel.CheckNode),
  pickParent: (): Promise<string | null> => call(Channel.PickParent),
  createProject: (ask: Omit<NewProjectAsk, 'parent'> & { parent: string }) => call(Channel.CreateProject, ask),
  dismissInvite: () => call(Channel.DismissInvite),
  clearProject: () => call(Channel.ClearProject),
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
  newProject: {
    agents: (): Promise<DetectedAgent[]> => call(Channel.NewProjectAgents),
    make: (id: number, request: LookRequest, round: number, slots: number[]): Promise<void> => call(Channel.NewProjectMake, id, request, round, slots),
    change: (id: number, look: Look, words: string, slot: number): Promise<void> => call(Channel.NewProjectChange, id, look, words, slot),
    build: (id: number, plan: BuildPlan): Promise<BuildResult> => call(Channel.NewProjectBuild, id, plan),
    cancel: (id: number): Promise<void> => call(Channel.NewProjectCancel, id),
    onEvent: (listener: (message: NewProjectPush) => void) => ipcRenderer.on(Channel.NewProjectEvent, (_event, message: NewProjectPush) => listener(message))
  },
  designRead: (file: string) => call(Channel.DesignRead, file),
  designConnect: () => call(Channel.DesignConnect),
  onRoute: (listener: (route: string) => void) => ipcRenderer.on(Channel.ShowRoute, (_event, route: string) => listener(route)),
  homeRoute: (on: boolean) => ipcRenderer.send(Channel.HomeRoute, on),
  onSettings: (listener: () => void) => ipcRenderer.on(Channel.ShowSettings, () => listener()),
  onState: (listener: (state: ShellState) => void) => ipcRenderer.on(Channel.State, (_event, state) => listener(state))
});
