import { basename } from 'node:path';
import { mergeRecents, type EditorRecent } from './editor-recents';
import { ChatState, ProjectKind, ProjectStatus, type CloudProject, type DeskState, type DeskSummary, type MenuProject } from '../../../inspect/src/webview/project-menu';
import type { HomeView } from '../../../inspect/src/webview/home/home-bridge';
import { inChatLayout } from '../../../inspect/src/webview/chat-layout';
import { allChats, type AllChat, type AllChatsProject } from '../../../inspect/src/host/chats/all-chats';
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
  state.tabs.map((tab) => ({
    key: tab.id,
    kind: ProjectKind.Open,
    name: tab.name,
    status: STATUS[tab.status],
    working: (summaries.get(tab.id) ?? IDLE).working,
    waiting: (summaries.get(tab.id) ?? IDLE).waiting,
    current: tab.id === state.active,
    at: 0,
    icon: projectIcon(tab.dir)
  }));

const recentProjects = (state: Desked): MenuProject[] => {
  const open = new Set(state.tabs.map((tab) => tab.dir));

  return state.recents
    .filter((recent) => !open.has(recent.dir))
    .slice(0, RECENT_SHOWN)
    .map((recent) => ({ key: recent.dir, kind: ProjectKind.Recent, name: recent.name, status: ProjectStatus.Ready, working: false, waiting: 0, current: false, at: recent.at, icon: null }));
};

const cloudProjects = (state: Desked): CloudProject[] => state.home.filter((row) => row.dir === null && row.projectId !== null).map((row) => ({ id: row.projectId!, name: row.name }));

const liveState = (summary: DeskSummary): ChatState => {
  if (summary.working) {
    return ChatState.Working;
  }

  return summary.waiting > 0 ? ChatState.Waiting : ChatState.Idle;
};

export const deskChats = (state: Desked, summaries: Map<string, DeskSummary>, viewer?: string | null): AllChat[] => {
  const open = new Set(state.tabs.map((tab) => tab.dir));
  const projects: AllChatsProject[] = [
    ...state.tabs.map((tab) => ({ key: tab.id, dir: tab.dir, name: tab.name, icon: projectIcon(tab.dir), state: liveState(summaries.get(tab.id) ?? IDLE) })),
    ...state.recents
      .filter((recent) => !open.has(recent.dir))
      .map((recent) => ({ key: recent.dir, dir: recent.dir, name: recent.name ?? basename(recent.dir), icon: projectIcon(recent.dir), state: ChatState.Idle }))
  ];

  return allChats({ projects, viewer });
};

export const deskState = (state: Desked, summaries: Map<string, DeskSummary>, platform: string, chats: AllChat[] = []): DeskState => ({
  projects: [...openProjects(state, summaries), ...recentProjects(state)],
  cloud: cloudProjects(state),
  chats,
  signedIn: state.email !== null,
  fullScreen: state.fullScreen,
  platform,
  updateReady: state.update.state === UpdateState.Ready
});

export type Homed = Pick<ShellState, 'tabs' | 'recents' | 'home' | 'email' | 'signingIn' | 'documents' | 'agent' | 'agents' | 'moreAgents'>;

export const homeView = (now: Homed, theirs: EditorRecent[] = []): HomeView => ({
  recents: mergeRecents(now.recents, theirs),
  open: now.tabs.map(({ id, name }) => ({ key: id, name })),
  cloud: now.home.filter((row) => row.dir === null && row.projectId !== null).map((row) => ({ id: row.projectId!, name: row.name, cloneUrl: row.cloneUrl })),
  email: now.email,
  signingIn: now.signingIn,
  documents: now.documents,
  agent: now.agent,
  agents: now.agents,
  moreAgents: now.moreAgents
});
