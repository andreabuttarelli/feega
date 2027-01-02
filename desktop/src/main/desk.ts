import { homedir } from 'node:os';
import { basename } from 'node:path';
import { freeFolder } from '../../../inspect/src/host/ai/free-folder';
import { mergeRecents, type EditorRecent } from './editor-recents';
import { emptyRail, type ChatRail } from '../../../inspect/src/webview/chat-groups';
import { emptyFilter, type NamedSelection, type ProjectFilterState } from '../../../inspect/src/webview/project-filter';
import { ChatState, ProjectKind, ProjectStatus, type CloudProject, type DeskState, type DeskSummary, type MenuProject } from '../../../inspect/src/webview/project-menu';
import type { PublishMark } from '../../../inspect/src/webview/publish-button';
import type { HomeView } from '../../../inspect/src/webview/home/home-bridge';
import { inChatLayout } from '../../../inspect/src/webview/chat-layout';
import { RAIL_DEFAULT_PX } from '../../../inspect/src/webview/rail-width';
import { allChats, chatsProject, type AllChat, type AllChatsProject, type IndexedProject } from '../../../inspect/src/host/chats/all-chats';
import { projectIcon } from './project-icon';
import { TabStatus, UpdateState, type ShellState } from './types';

const RECENT_SHOWN = 8;
const IDLE: DeskSummary = { working: false, waiting: 0 };

const STATUS: Record<TabStatus, ProjectStatus> = {
  [TabStatus.Asleep]: ProjectStatus.Ready,
  [TabStatus.Starting]: ProjectStatus.Starting,
  [TabStatus.Ready]: ProjectStatus.Ready,
  [TabStatus.Failed]: ProjectStatus.Failed
};

export type Desked = Pick<ShellState, 'tabs' | 'active' | 'recents' | 'home' | 'email' | 'fullScreen' | 'update'>;

export const chatLayoutOn = (state: Pick<ShellState, 'editor'>): boolean => inChatLayout(state.editor);

const openProjects = (state: Desked, summaries: Map<string, DeskSummary>): MenuProject[] =>
  state.tabs.map((tab) => {
    const summary = summaries.get(tab.id) ?? IDLE;

    return {
      key: tab.id,
      kind: ProjectKind.Open,
      name: tab.name,
      status: STATUS[tab.status],
      working: summary.working,
      waiting: summary.waiting,
      inbox: summary.inbox ?? [],
      current: tab.id === state.active,
      at: 0,
      icon: projectIcon(tab.dir),
      folder: tab.dir,
      tabs: tab.views,
      activeTab: tab.view,
      branch: tab.branch ?? null,
      mainBranch: tab.mainBranch ?? null,
      publishMark: summary.publishMark ?? ('none' as PublishMark),
      publishDisabled: summary.publishDisabled ?? false,
      canPublish: summary.canPublish ?? false,
      hasGit: summary.hasGit ?? Boolean(tab.branch)
    };
  });

const recentProjects = (state: Desked): MenuProject[] => {
  const open = new Set(state.tabs.map((tab) => tab.dir));

  return state.recents
    .filter((recent) => !open.has(recent.dir))
    .slice(0, RECENT_SHOWN)
    .map((recent) => ({ key: recent.dir, kind: ProjectKind.Recent, name: recent.name, status: ProjectStatus.Ready, working: false, waiting: 0, current: false, at: recent.at, icon: null, folder: recent.dir }));
};

const cloudProjects = (state: Desked): CloudProject[] => state.home.filter((row) => row.dir === null && row.projectId !== null).map((row) => ({ id: row.projectId!, name: row.name }));

const liveState = (summary: DeskSummary): ChatState => {
  if (summary.working) {
    return ChatState.Working;
  }

  return summary.waiting > 0 ? ChatState.Waiting : ChatState.Idle;
};

const liveOf = (summary: DeskSummary) => ({
  state: liveState(summary),
  scene: summary.chats ?? [],
  ...(summary.unsaved !== undefined && { unsaved: summary.unsaved }),
  ...(summary.workingChats !== undefined && { workingChats: summary.workingChats }),
  ...(summary.waitingChats !== undefined && { waitingChats: summary.waitingChats })
});

type ResolvedProject = { dir: string; icon: string | null; indexed: IndexedProject | null };

const resolvedProjects = new Map<string, ResolvedProject>();

const resolvedOf = (dir: string): ResolvedProject => {
  const known = resolvedProjects.get(dir);
  if (known && known.indexed !== null) {
    return known;
  }
  const indexed = chatsProject(dir);
  const found = known ? { ...known, dir: indexed?.dir ?? known.dir, indexed } : { dir: indexed?.dir ?? dir, icon: projectIcon(dir), indexed };
  resolvedProjects.set(dir, found);

  return found;
};

export const deskChats = (state: Desked, summaries: Map<string, DeskSummary>, viewer?: string | null, atHome: DeskSummary = IDLE): AllChat[] => {
  const open = new Set(state.tabs.map((tab) => tab.dir));
  const home = freeFolder(homedir());
  const homeFound = chatsProject(home);
  const projects: AllChatsProject[] = [
    ...state.tabs.map((tab) => {
      const found = resolvedOf(tab.dir);
      const summary = summaries.get(tab.id) ?? IDLE;

      return {
        key: tab.id,
        dir: found.dir,
        name: tab.name,
        icon: found.icon,
        ...liveOf(summary),
        indexed: found.indexed
      };
    }),
    ...state.recents
      .filter((recent) => !open.has(recent.dir))
      .map((recent) => {
        const found = resolvedOf(recent.dir);

        return { key: recent.dir, dir: found.dir, name: recent.name ?? basename(recent.dir), icon: found.icon, state: ChatState.Idle, indexed: found.indexed };
      }),
    ...(homeFound ? [{ key: home, dir: homeFound.dir, name: '', icon: null, ...liveOf(atHome), indexed: homeFound }] : [])
  ];

  return allChats({ projects, viewer });
};

export const deskState = (state: Desked, summaries: Map<string, DeskSummary>, platform: string, chats: AllChat[] = [], railOpen = false, railWidth = RAIL_DEFAULT_PX, filter: ProjectFilterState = emptyFilter(), selections: NamedSelection[] = [], chatRail: ChatRail = emptyRail()): DeskState => ({
  projects: [...openProjects(state, summaries), ...recentProjects(state)],
  cloud: cloudProjects(state),
  chats,
  railOpen,
  railWidth,
  signedIn: state.email !== null,
  fullScreen: state.fullScreen,
  platform,
  updateReady: state.update.state === UpdateState.Ready,
  filter,
  selections,
  chatRail
});

export type Homed = Pick<ShellState, 'tabs' | 'recents' | 'home' | 'email' | 'signingIn' | 'documents' | 'agent' | 'agents' | 'moreAgents'> & { computers?: HomeView['computers'] };

export const homeView = (now: Homed, theirs: EditorRecent[] = []): HomeView => ({
  recents: mergeRecents(now.recents, theirs),
  open: now.tabs.map(({ id, name }) => ({ key: id, name })),
  cloud: now.home.filter((row) => row.dir === null && row.projectId !== null).map((row) => ({ id: row.projectId!, name: row.name, cloneUrl: row.cloneUrl })),
  computers: now.computers ?? [],
  email: now.email,
  signingIn: now.signingIn,
  documents: now.documents,
  agent: now.agent,
  agents: now.agents,
  moreAgents: now.moreAgents
});
