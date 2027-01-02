import type { Settings } from '../../../inspect/src/settings';
import type { HomeRow } from './home-projects';
import type { GithubMenu } from '../../../inspect/src/host/github-account';
import type { Team } from '../../../inspect/src/host/teams';
import type { TeamDetail } from './team-api';

export enum TabStatus {
  Asleep = 'asleep',
  Starting = 'starting',
  Ready = 'ready',
  Failed = 'failed'
}

export type ViewInfo = { id: string; title: string; closable: boolean; kind?: string; split?: boolean; pinned?: boolean };

export type TabInfo = { id: string; dir: string; name: string; status: TabStatus; message: string; log: string[]; url: string; views: ViewInfo[]; view: string; branch?: string | null; mainBranch?: string | null };

export type RecentInfo = { dir: string; name: string; framework: string; at: number; exists: boolean };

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

export type ProjectState = { name: string; step: string; line: string; error: string; lines?: string[] };

export type ShellState = { usage: number | null; tabs: TabInfo[]; active: string | null; email: string | null; teams: Team[]; team: TeamDetail | null; github: GithubMenu | null; signingIn: boolean; skipped: boolean; recents: RecentInfo[]; home: HomeRow[]; preferences: Preferences; update: UpdateInfo; node: NodeState; project: ProjectState | null; invite: boolean; documents: string; fullScreen: boolean; editor: Settings; agent: string | null; agents: AgentChoice[]; moreAgents: AgentMore[] };

export type AgentChoice = { id: string; label: string };

export type AgentMore = AgentChoice & { install: string };

export type AskOutcome = { kind: 'reply'; text: string } | { kind: 'signed-out'; label: string } | { kind: 'none' };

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
  FoldersDropped = 'folders-dropped',
  CloseTab = 'close-tab',
  RetryTab = 'retry-tab',
  Activate = 'activate',
  SetPreferences = 'set-preferences',
  Preferences = 'preferences',
  OpenLink = 'open-link',
  Overlay = 'overlay',
  Menu = 'menu',
  LogoMenu = 'logo-menu',
  PhoneMenu = 'phone-menu',
  Usage = 'usage',
  ShowSettings = 'show-settings',
  OpenSettings = 'open-settings',
  SetEditorSetting = 'set-editor-setting',
  CheckUpdates = 'check-updates',
  InstallUpdate = 'install-update',
  Quit = 'quit',
  CheckNode = 'check-node',
  PickParent = 'pick-parent',
  CreateProject = 'create-project',
  DismissInvite = 'dismiss-invite',
  ClearProject = 'clear-project',
  Alert = 'alert',
  AlertClear = 'alert-clear',
  Report = 'report',
  CapturePage = 'capture-page',
  CapturePageSnap = 'capture-page-snap',
  SavePng = 'save-png',
  SaveFile = 'save-file',
  RevealFile = 'reveal-file',
  OpenChat = 'open-chat',
  OpenUrl = 'open-url',
  Copy = 'copy',
  Views = 'views',
  Immersive = 'immersive',
  Playing = 'playing',
  ClickHeard = 'click-heard',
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
  AcceptInvite = 'accept-invite',
  NewProjectAgents = 'np-agents',
  DesignRead = 'np-design-read',
  DesignConnect = 'np-design-connect',
  NewProjectMake = 'np-make',
  NewProjectChange = 'np-change',
  NewProjectBuild = 'np-build',
  HomeFills = 'home-fills',
  NewProjectCancel = 'np-cancel',
  NewProjectEvent = 'np-event',
  Desk = 'desk',
  DeskAct = 'desk-act',
  DeskSummary = 'desk-summary',
  TakeTab = 'take-tab',
  DeskShowTab = 'desk-show-tab',
  DeskAddChat = 'desk-add-chat',
  DeskInbox = 'desk-inbox',
  DeskCloseTab = 'desk-close-tab',
  DeskProjectMenu = 'desk-project-menu',
  TakeAsks = 'take-asks',
  TakeChat = 'take-chat',
  QueueAsk = 'queue-ask',
  PushAsk = 'push-ask',
  ForgetRecent = 'forget-recent',
  ChooseAgent = 'choose-agent',
  HomeVoice = 'home-voice',
  SignInAgent = 'sign-in-agent',
  HoldNewAsk = 'hold-new-ask',
  ThreadNow = 'thread-now',
  Landing = 'landing',
  Arrival = 'arrival',
  Arrived = 'arrived',
  KeepStage = 'keep-stage',
  HomeState = 'home-state',
  HomeRoute = 'home-route',
  HomeProduct = 'home-product',
  FlushWork = 'flush-work',
  AskAgent = 'ask-agent',
  ShowRoute = 'show-route',
  PlaceHome = 'place-home',
  PlaceProject = 'place-project',
  PlaceFolder = 'place-folder',
  PlaceTake = 'place-take',
  PlaceCarry = 'place-carry'
}
