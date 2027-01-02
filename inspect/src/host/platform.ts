import type { NotifyOutcome, Outgoing } from './notify/notify-host';
import type { Holder } from './awake/keeper';
import type { PushEvent } from '../../../packages/share-protocol/src/push';
import type { PhoneOutcome } from './push/phone-push';
import type { GitRun } from './git-panel';
import type { SessionRepo } from './git-session/repo';
import type { Peeks } from './agent-runs/git-worktrees';
import type { Worktrees } from './agent-runs/worktrees';
import type { PublishedBridge } from './local-bridge/publish';
import type { BridgeState } from './local-bridge/server';
import type { AgentId, Browser, FileShow, HostMessage, Source, ViewMessage } from '../messages';
import type { Catalog } from '../../../packages/library/src/catalog';
import type { ProFetch } from './pro-insert';
import type { AccountStore } from './account';
import type { CommentsCloud } from './comments';
import type { PhonePort } from './phone-port';
import type { GroupAway } from './ai/group-messages';
import type { SharePort } from './share/share-port-factory';
import type { ProjectsApi } from './projects-sync';
import type { CarryApi } from '../../../packages/carry-on/src/host';
import type { TeamsApi } from './teams';
import type { OnboardingStore } from './onboarding';
import type { ProfileStore } from './profile-store';
import type { SupportStore } from './support';
import type { PluginsHost } from './plugins-session';
import type { UsageHost } from './usage';
import type { SkillHintHost } from './skill-hint';
import type { AgentEnv } from './agents';
import type { OpenAgent } from './ai/agent-session';
import type { Adapters } from './ai/adapters';
import type { AlertPort } from './ai/agent-alert';
import type { NudgePort } from './report-nudge';
import type { SettingKey, SettingValue, Settings } from '../settings';
import type { SaveAsk, SaveResult } from './save-file';

type Thenable<T> = PromiseLike<T>;

export enum Stored {
  Prefs = 'feegaInspect.prefs',
  History = 'feegaInspect.history',
  App = 'feegaInspect.app',
  ShareNotice = 'feegaInspect.shareNotice',
  SettingsNotice = 'feegaInspect.settingsNotice',
  Pids = 'feegaInspect.pids',
  SkillHint = 'feegaInspect.skillHint',
  SkillHintShown = 'feegaInspect.skillHintShown',
  SkillInstalledSent = 'feegaInspect.skillInstalledSent',
  TelemetryNoticeTerminal = 'feegaInspect.telemetryNoticeTerminal',
  TelemetryNoticeEditor = 'feegaInspect.telemetryNoticeEditor',
  AiPolicy = 'feegaInspect.aiPolicy',
  HelperProviders = 'feegaInspect.helperProviders',
  AutoCompact = 'feegaInspect.autoCompact',
  AiChats = 'feegaInspect.aiChats',
  SignInChoice = 'feegaInspect.signInChoice',
  Session = 'feegaInspect.session',
  EditDestination = 'feegaInspect.editDestination',
  EditSession = 'feegaInspect.editSession',
  ReportNudge = 'feegaInspect.reportNudge',
  AgentImports = 'feegaInspect.agentImports',
  ViewActions = 'feegaInspect.viewActions',
  ViewFunctions = 'feegaInspect.viewFunctions',
  ViewSecrets = 'feegaInspect.viewSecrets',
  Welcome = 'feegaInspect.welcome',
  Team = 'feegaInspect.team',
  FigmaTokens = 'feegaInspect.figmaTokens',
  Work = 'feegaInspect.work',
  TurnLog = 'feegaInspect.turnLog',
  CloudNewer = 'feegaInspect.cloudNewer'
}

import type { EditTrees } from './edit-destination/trees';
import type { Password } from './chrome-session/read';
import type { Watch } from './file-watch';
import type { NoticeHost } from './whats-new';

export type ChosenImage = { name: string; bytes: Uint8Array };

export type Transport = {
  send: (message: ViewMessage) => unknown;
  receive: (handle: (message: HostMessage) => unknown) => void;
};

export enum ProjectChoice {
  Switcher = 'switcher',
  Host = 'host'
}

export type Platform = Transport & {
  projectChoice?: ProjectChoice;
  version: string;
  launcher: string;
  settings: () => Settings;
  setSetting: (key: SettingKey, value: SettingValue) => Promise<unknown>;
  stored: <T>(key: Stored) => T | undefined;
  store: (key: Stored, value: unknown) => Promise<unknown>;
  log: (line: string) => void;
  showLogs: () => unknown;
  openSource: (root: string, at: Source) => Promise<unknown>;
  copyText?: (text: string) => Promise<unknown>;
  revealSource?: (root: string, at: Source) => Promise<unknown>;
  showFile?: (path: string, how: FileShow) => unknown;
  saveFile?: (ask: SaveAsk) => Promise<SaveResult>;
  showDiff: (path: string, before: string) => Promise<unknown>;
  confirm: (question: string, yes: string) => Promise<boolean>;
  remoteWrite?: (path: string) => Promise<boolean>;
  chooseApp: (apps: string[], workspace: string) => Promise<string | null>;
  chooseScript: (scripts: string[], app: string) => Promise<string | null>;
  openExternal: (url: string) => unknown;
  openSettings: (key: SettingKey) => unknown;
  sourceControl: () => unknown;
  git?: (root: string) => GitRun;
  sessionRepo?: (root: string) => SessionRepo;
  agentWorktrees?: (root: string) => Worktrees;
  peeks?: (root: string) => Peeks;
  editWorktrees?: (root: string) => Worktrees;
  editTrees?: (root: string) => EditTrees;
  openProject?: (dir: string) => Promise<unknown>;
  notify: (text: string) => unknown;
  warn: (text: string, action?: string) => Promise<boolean>;
  pickImage?: () => Promise<ChosenImage | null>;
  library?: () => Promise<Catalog | null>;
  proFiles?: ProFetch;
  watchFiles?: Watch;
  usage?: UsageHost;
  localBridge?: (projectRoot: string, state: BridgeState) => Promise<PublishedBridge>;
  account: AccountStore;
  cloud?: CommentsCloud;
  projects?: ProjectsApi;
  carry?: CarryApi;
  teams?: TeamsApi;
  notifyUser?: (message: Outgoing) => Promise<NotifyOutcome>;
  notifyPhone?: (events: PushEvent[]) => Promise<PhoneOutcome>;
  share?: SharePort;
  phone?: PhonePort;
  groupAway?: GroupAway;
  onboarding: OnboardingStore;
  profile?: ProfileStore;
  notices?: NoticeHost;
  support?: SupportStore;
  plugins?: PluginsHost;
  skillHint?: SkillHintHost;
  iconsDir?: string;
  secrets?: { get: (key: string) => Thenable<string | undefined>; store: (key: string, value: string) => Thenable<void>; delete: (key: string) => Thenable<void> };
  browserSignIn?: { home: string; appDirs?: string[]; defaultBrowser?: () => Promise<Browser | null>; password: Password; openIn?: (browser: Browser, url: string) => unknown };
  agents?: () => AgentId[];
  adapterDir?: string;
  runsDir?: string;
  awakeHolder?: Holder;
  chatImagesDir?: string;
  dictationDir?: string;
  dictationApp?: string;
  backupHome?: string;
  flowsCacheDir?: string;
  editJournalFile?: string;
  alerts?: AlertPort;
  report?: NudgePort;
  keeper?: string;
  ai?: { env: () => AgentEnv; open: OpenAgent; adapters?: Adapters; home?: string };
};
