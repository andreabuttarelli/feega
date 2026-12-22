import type { Settings } from '../../../inspect/src/settings';
import type { HomeRow } from './home-projects';
import type { GithubMenu } from '../../../inspect/src/host/github-account';
import type { Team } from '../../../inspect/src/host/teams';
import type { TeamDetail } from './team-api';

export enum TabStatus {
  Starting = 'starting',
  Ready = 'ready',
  Failed = 'failed'
}

export type ViewInfo = { id: string; title: string; closable: boolean };

export type TabInfo = { id: string; dir: string; name: string; status: TabStatus; message: string; log: string[]; url: string; views: ViewInfo[]; view: string };

export type RecentInfo = { dir: string; name: string; framework: string; at: number };

export type Preferences = { editorPort: number; reopenOnLaunch: boolean; automaticUpdates: boolean; cloud: boolean };

export enum UpdateState {
  Idle = 'idle',
  Checking = 'checking',
  Downloading = 'downloading',
  Available = 'available',
  Ready = 'ready',
  UpToDate = 'up-to-date',
  Failed = 'failed'
}

export type UpdateInfo = { state: UpdateState; version: string; message: string };

export enum NodeStatus {
  Checking = 'checking',
  Ready = 'ready',
  Problem = 'problem'
}

export type NodeState = { status: NodeStatus; message: string };

export const MIGRATE_STEP = 'importing from Figma Sites';
export const MIGRATE_FAILED_STEP = 'import from Figma Sites failed';
export const MIGRATE_DONE_STEP = 'imported from Figma Sites';

export type ProjectState = { name: string; step: string; line: string; error: string; lines?: string[] };

export type ShellState = { tabs: TabInfo[]; active: string | null; email: string | null; teams: Team[]; team: TeamDetail | null; github: GithubMenu | null; signingIn: boolean; skipped: boolean; recents: RecentInfo[]; home: HomeRow[]; preferences: Preferences; update: UpdateInfo; node: NodeState; project: ProjectState | null; invite: boolean; documents: string; onboarded: boolean; fullScreen: boolean; editor: Settings };

export enum Link {
  Account = 'account',
  Billing = 'billing',
  Studios = 'studios',
  Machines = 'machines',
  Links = 'links',
  Github = 'github',
  Docs = 'docs',
  Community = 'community',
  Node = 'node'
}

export enum Channel {
  State = 'state',
  GetState = 'get-state',
  SignIn = 'sign-in',
  CancelSignIn = 'cancel-sign-in',
  SignOut = 'sign-out',
  Skip = 'skip',
  PickFolder = 'pick-folder',
  OpenDir = 'open-dir',
  CloseTab = 'close-tab',
  RetryTab = 'retry-tab',
  Activate = 'activate',
  SetPreferences = 'set-preferences',
  OpenLink = 'open-link',
  Overlay = 'overlay',
  Menu = 'menu',
  ShowSettings = 'show-settings',
  OpenSettings = 'open-settings',
  SetEditorSetting = 'set-editor-setting',
  CheckUpdates = 'check-updates',
  InstallUpdate = 'install-update',
  Quit = 'quit',
  CheckNode = 'check-node',
  PickParent = 'pick-parent',
  CreateProject = 'create-project',
  MigrateSite = 'migrate-site',
  DismissInvite = 'dismiss-invite',
  ClearProject = 'clear-project',
  Alert = 'alert',
  AlertClear = 'alert-clear',
  Report = 'report',
  CapturePage = 'capture-page',
  CapturePageSnap = 'capture-page-snap',
  SavePng = 'save-png',
  RevealFile = 'reveal-file',
  OpenChat = 'open-chat',
  FinishOnboarding = 'finish-onboarding',
  ReplayOnboarding = 'replay-onboarding',
  OpenUrl = 'open-url',
  Copy = 'copy',
  DetectAgents = 'detect-agents',
  Views = 'views',
  Immersive = 'immersive',
  Playing = 'playing',
  ShowView = 'show-view',
  CloseView = 'close-view',
  PickView = 'pick-view',
  DropView = 'drop-view',
  RefreshProjects = 'refresh-projects',
  OpenInBrowser = 'open-in-browser',
  CloneProject = 'clone-project',
  ChooseTeam = 'choose-team',
  ManageTeam = 'manage-team',
  TeamOp = 'team-op',
  CreateTeam = 'create-team',
  AcceptInvite = 'accept-invite'
}
