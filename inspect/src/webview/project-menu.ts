import type { ChatRow } from '../messages';
import type { ChatRail } from './chat-groups';
import type { InboxItem } from './inbox-item';
import type { PublishMark } from './publish-button';
import type { NamedSelection, ProjectFilterState } from './project-filter';

export enum ProjectStatus {
  Starting = 'starting',
  Ready = 'ready',
  Failed = 'failed'
}

export enum ProjectKind {
  Open = 'open',
  Recent = 'recent'
}

export type DeskTab = { id: string; title: string; closable: boolean; kind?: string; split?: boolean; pinned?: boolean };

export type DeskTabs = { tabs: DeskTab[]; active: string; branch?: string | null; mainBranch?: string | null };

export type DeskTabAsk = { act: DeskAct.ShowTab | DeskAct.CloseTab | DeskAct.ProjectMenu | DeskAct.AddChat; tab: string };

export type MenuProject = { key: string; kind: ProjectKind; name: string; status: ProjectStatus; working: boolean; waiting: number; current: boolean; at: number; icon: string | null; tabs?: DeskTab[]; activeTab?: string; branch?: string | null; mainBranch?: string | null; folder?: string | null; publishMark?: PublishMark; publishDisabled?: boolean; canPublish?: boolean; hasGit?: boolean; inbox?: InboxItem[] };

export type CloudProject = { id: string; name: string };

export enum ChatState {
  Idle = 'idle',
  Working = 'working',
  Waiting = 'waiting'
}

export type DeskChat = {
  project: string;
  projectKey?: string;
  projectName: string;
  icon: string | null;
  chat: string;
  title: string;
  last?: string;
  agent: string;
  slug: string | null;
  face: { shape: string; color: string; face: string } | null;
  name?: string;
  author?: string;
  archived?: boolean;
  open?: boolean;
  free?: true;
  updatedAt: number;
  state: ChatState;
};

export enum SeatRole {
  Shell = 'shell',
  Guest = 'guest'
}

export type SeatSize = { w: number; h: number };

export type SeatBox = SeatSize & { x: number; y: number };

export type ChatBox = SeatBox & { r: number };

export type SeatCut = { chats: ChatBox[]; windowW: number };

export type DeskSeat = { role: SeatRole; page: string; covered: boolean; reached?: boolean; cut?: SeatCut };

export type SeatRoom = { page: SeatBox; size: SeatSize; over: boolean; chats: ChatBox[] };

export type DeskState = {
  projects: MenuProject[];
  cloud: CloudProject[];
  chats: DeskChat[];
  railOpen: boolean;
  railWidth: number;
  signedIn: boolean;
  fullScreen: boolean;
  platform: string;
  updateReady: boolean;
  filter?: ProjectFilterState;
  selections?: NamedSelection[];
  chatRail?: ChatRail;
  seat?: DeskSeat;
};

export enum DeskAct {
  Switch = 'switch',
  AddChat = 'add-chat',
  PickFolder = 'pick-folder',
  OpenCloud = 'open-cloud',
  CloudHome = 'cloud-home',
  Store = 'store',
  NewProduct = 'new-product',
  CancelSignIn = 'cancel-sign-in',
  SignOut = 'sign-out',
  InstallUpdate = 'install-update',
  CheckUpdates = 'check-updates',
  CloseProject = 'close-project',
  OpenBrowser = 'open-browser',
  ShowFolder = 'show-folder',
  ToggleRail = 'toggle-rail',
  SetRailWidth = 'set-rail-width',
  ShowTab = 'show-tab',
  CloseTab = 'close-tab',
  ProjectMenu = 'project-menu',
  FilterAll = 'filter-all',
  FilterOnly = 'filter-only',
  FilterToggle = 'filter-toggle',
  FilterNamed = 'filter-named',
  FilterSave = 'filter-save',
  FilterRename = 'filter-rename',
  FilterDelete = 'filter-delete',
  FilterRestore = 'filter-restore',
  ChatRail = 'chat-rail',
  Inbox = 'inbox',
  SetRoom = 'set-room',
  TakeShell = 'take-shell',
  ReachChat = 'reach-chat'
}

export enum MenuPart {
  Add = 'add',
  Chat = 'chat',
  Publish = 'publish',
  Share = 'share'
}

export const PART_AT = '@';

export enum DropPage {
  Root = 'root',
  Cloud = 'cloud'
}

export type DeskSummary = { working: boolean; waiting: number; editing?: boolean; publishMark?: PublishMark; publishDisabled?: boolean; canPublish?: boolean; hasGit?: boolean; chats?: string[]; workingChats?: string[]; waitingChats?: string[]; unsaved?: UnsavedChat[]; inbox?: InboxItem[] };

export type UnsavedChat = Pick<ChatRow, 'id' | 'agent' | 'slug' | 'title' | 'updatedAt' | 'author' | 'face' | 'name' | 'free'>;

export type { NamedSelection, ProjectFilterState };

export type DeskBridge = {
  shell?: 'tauri';
  foldersOnly?: true;
  state: () => Promise<DeskState>;
  onState: (handle: (state: DeskState) => void) => void;
  act: (act: DeskAct, key?: string, chat?: string, tab?: string) => void;
  onChat?: (handle: (chat: string) => void) => void;
  takeChat?: () => Promise<string | null>;
  onShowTab?: (handle: (tab: string) => void) => void;
  onCloseTab?: (handle: (tab: string) => void) => void;
  onProjectMenu?: (handle: (part: string | null) => void) => void;
  takeTab?: () => Promise<DeskTabAsk[]>;
  onInbox?: (handle: (ask: string) => void) => void;
  onAddChat?: (handle: (chat: string) => void) => void;
  summary: (summary: DeskSummary) => void;
  takeAsks?: () => Promise<string[]>;
  onAsk?: (handle: (text: string) => void) => void;
};

export const SEARCH_ABOVE = 6;

export const STATE_WORDS = {
  open: 'open',
  working: 'Your agent is working',
  starting: 'starting',
  failed: 'did not start',
  recent: 'recent'
};

export const stateWords = (project: MenuProject): string => {
  if (project.kind === ProjectKind.Recent) {
    return STATE_WORDS.recent;
  }
  if (project.status === ProjectStatus.Failed) {
    return STATE_WORDS.failed;
  }
  if (project.status === ProjectStatus.Starting) {
    return STATE_WORDS.starting;
  }
  if (project.working) {
    return STATE_WORDS.working;
  }

  return project.waiting > 0 ? `${project.waiting} to decide` : STATE_WORDS.open;
};

export const matching = (projects: MenuProject[], query: string): MenuProject[] => {
  const needle = query.trim().toLowerCase();

  return needle ? projects.filter((project) => project.name.toLowerCase().includes(needle)) : projects;
};

export const inRail = (projects: MenuProject[]): MenuProject[] => projects.filter((project) => project.kind === ProjectKind.Open);

export enum TileDot {
  None = 'none',
  Working = 'working',
  Decide = 'decide',
  Failed = 'failed'
}

export const dotOf = (project: MenuProject): TileDot => {
  if (project.status === ProjectStatus.Failed) {
    return TileDot.Failed;
  }
  if (project.working) {
    return TileDot.Working;
  }

  return project.waiting > 0 ? TileDot.Decide : TileDot.None;
};

export const abbreviations = (names: string[]): string[] => {
  const taken = new Set<string>();

  return names.map((name) => {
    const letters = [...name.trim().toLowerCase()];
    const first = letters[0] ?? '?';
    const candidates = letters.slice(1).map((next) => first + next);
    const pick = candidates.find((candidate) => !taken.has(candidate)) ?? candidates[0] ?? first;
    taken.add(pick);

    return pick;
  });
};

const RING_FULL = 100;

export const ringArc = (percent: number | null): string => {
  const filled = Math.min(RING_FULL, Math.max(0, percent ?? 0));

  return `${filled} ${RING_FULL - filled}`;
};
