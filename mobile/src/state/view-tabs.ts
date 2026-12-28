import { ChatSide } from '../../../packages/desktop-ui/src/shell';
import { closeTab, orderedTabs, rememberedTabs } from '../../../packages/desktop-ui/src/tabs';
import { ItemKind, type Item, type Proposal } from '../transport/types';

export enum ViewTabKind {
  Page = 'page',
  Proposal = 'proposal',
  File = 'file',
  Artifact = 'artifact',
  Swipes = 'swipes',
  Projects = 'projects'
}

export enum ArtifactTabShape {
  Note = 'note',
  Page = 'page'
}

export type ViewTab =
  | { id: string; kind: ViewTabKind.Page; title: string; url: string; route: string; pinned?: boolean }
  | { id: string; kind: ViewTabKind.Proposal; title: string; proposal: Proposal; pinned?: boolean }
  | { id: string; kind: ViewTabKind.File; title: string; chat: string; path: string; line: number; pinned?: boolean }
  | { id: string; kind: ViewTabKind.Artifact; title: string; chat: string; path: string; shape: ArtifactTabShape; pinned?: boolean }
  | { id: string; kind: ViewTabKind.Swipes; title: string; pinned?: boolean }
  | { id: string; kind: ViewTabKind.Projects; title: string; pinned?: boolean };

export type ViewTabsState = {
  tabs: ViewTab[];
  active: string | null;
  closed: ViewTab[];
  side: ChatSide;
};

const FILE_NAME_SEP = '/';
const SWIPES_ID = 'swipes';
const PROJECTS_ID = 'projects';

const fileNameOf = (path: string): string => path.split(FILE_NAME_SEP).at(-1) ?? path;

export const emptyTabs = (): ViewTabsState => ({ tabs: [], active: null, closed: [], side: ChatSide.Left });

export const pageTabOf = ({ title, url, route = '' }: { title: string; url: string; route?: string }): Extract<ViewTab, { kind: ViewTabKind.Page }> => ({
  id: `page:${url}`,
  kind: ViewTabKind.Page,
  title: title || route || 'Page',
  url,
  route
});

export const proposalTabOf = (proposal: Proposal): Extract<ViewTab, { kind: ViewTabKind.Proposal }> => ({
  id: `proposal:${proposal.id}`,
  kind: ViewTabKind.Proposal,
  title: proposal.route || proposal.title || 'Proposal',
  proposal
});

export const fileTabOf = ({ chat, path, line }: { chat: string; path: string; line: number }): Extract<ViewTab, { kind: ViewTabKind.File }> => ({
  id: `file:${path}`,
  kind: ViewTabKind.File,
  title: fileNameOf(path),
  chat,
  path,
  line
});

export const artifactTabOf = ({ chat, path, title, shape }: { chat: string; path: string; title: string; shape: ArtifactTabShape }): Extract<ViewTab, { kind: ViewTabKind.Artifact }> => ({
  id: `artifact:${path}`,
  kind: ViewTabKind.Artifact,
  title: title || fileNameOf(path),
  chat,
  path,
  shape
});

export const swipesTab = (): Extract<ViewTab, { kind: ViewTabKind.Swipes }> => ({
  id: SWIPES_ID,
  kind: ViewTabKind.Swipes,
  title: 'Swipes'
});

export const projectsTab = (): Extract<ViewTab, { kind: ViewTabKind.Projects }> => ({
  id: PROJECTS_ID,
  kind: ViewTabKind.Projects,
  title: 'Projects'
});

export const openTab = (state: ViewTabsState, tab: ViewTab): ViewTabsState => {
  const exists = state.tabs.some((one) => one.id === tab.id);
  const next = exists ? state.tabs.map((one) => (one.id === tab.id ? { ...one, ...tab } : one)) : [...state.tabs, tab];

  return { ...state, tabs: orderedTabs(next), active: tab.id };
};

export const selectTab = (state: ViewTabsState, id: string): ViewTabsState => {
  if (!state.tabs.some((tab) => tab.id === id)) {
    return state;
  }

  return { ...state, active: id };
};

export const removeTab = (state: ViewTabsState, id: string): ViewTabsState => {
  const result = closeTab(state.tabs, id, state.active);
  if (!result.gone) {
    return state;
  }

  return { ...state, tabs: result.tabs, active: result.active, closed: rememberedTabs(state.closed, result.gone) };
};

export const reopenTab = (state: ViewTabsState): ViewTabsState => {
  const last = state.closed.at(-1);
  if (!last) {
    return state;
  }

  return { ...openTab(state, last), closed: state.closed.slice(0, -1) };
};

export const flipSide = (state: ViewTabsState): ViewTabsState => ({
  ...state,
  side: state.side === ChatSide.Left ? ChatSide.Right : ChatSide.Left
});

export function chatViewsOf(items: Item[], proposals: Proposal[], chat: string | null): ViewTab[] {
  const seen = new Set<string>();
  const views: ViewTab[] = [];
  const push = (tab: ViewTab) => {
    if (seen.has(tab.id)) {
      return;
    }

    seen.add(tab.id);
    views.push(tab);
  };

  for (const item of items) {
    if (item.kind === ItemKind.Preview && item.preview.url) {
      push(pageTabOf(item.preview));
    }

    if (item.kind === ItemKind.Proposal) {
      push(proposalTabOf(item.proposal));
    }
  }

  if (chat) {
    for (const proposal of proposals) {
      if (proposal.chat === chat) {
        push(proposalTabOf(proposal));
      }
    }
  }

  return views;
}
