import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { ChatSide } from '../../../packages/desktop-ui/src/shell';
import {
  ArtifactTabShape,
  ViewTabKind,
  artifactTabOf,
  emptyTabs,
  fileTabOf,
  flipSide,
  openTab,
  pageTabOf,
  projectsTab,
  proposalTabOf,
  removeTab,
  reopenTab,
  selectTab,
  swipesTab,
  type ViewTab,
  type ViewTabsState
} from '../state/view-tabs';
import type { Proposal } from '../transport/types';

type ViewTabsCtx = {
  state: ViewTabsState;
  activeTab: ViewTab | null;
  chatViews: ViewTab[];
  draggedWidth: number | null;
  setDraggedWidth: (width: number | null) => void;
  setChatViews: (views: ViewTab[]) => void;
  open: (tab: ViewTab) => void;
  openPageTab: (page: { title: string; url: string; route?: string }) => void;
  openProposalTab: (proposal: Proposal) => void;
  openFileTab: (file: { chat: string; path: string; line: number }) => void;
  openArtifactTab: (artifact: { chat: string; path: string; title: string; shape: ArtifactTabShape }) => void;
  openKind: (kind: ViewTabKind.Swipes | ViewTabKind.Projects) => void;
  select: (id: string) => void;
  close: (id: string) => void;
  reopen: () => void;
  flip: () => void;
};

const NOTHING: ViewTabsCtx = {
  state: { tabs: [], active: null, closed: [], side: ChatSide.Left },
  activeTab: null,
  chatViews: [],
  draggedWidth: null,
  setDraggedWidth: () => undefined,
  setChatViews: () => undefined,
  open: () => undefined,
  openPageTab: () => undefined,
  openProposalTab: () => undefined,
  openFileTab: () => undefined,
  openArtifactTab: () => undefined,
  openKind: () => undefined,
  select: () => undefined,
  close: () => undefined,
  reopen: () => undefined,
  flip: () => undefined
};

const Ctx = createContext<ViewTabsCtx>(NOTHING);

export const useViewTabs = (): ViewTabsCtx => useContext(Ctx);

export function ViewTabsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ViewTabsState>(emptyTabs);
  const [draggedWidth, setDraggedWidth] = useState<number | null>(null);
  const [chatViews, setChatViews] = useState<ViewTab[]>([]);

  const open = useCallback((tab: ViewTab) => setState((current) => openTab(current, tab)), []);
  const select = useCallback((id: string) => setState((current) => selectTab(current, id)), []);
  const close = useCallback((id: string) => setState((current) => removeTab(current, id)), []);
  const reopen = useCallback(() => setState((current) => reopenTab(current)), []);
  const flip = useCallback(() => setState((current) => flipSide(current)), []);

  const openPageTab = useCallback((page: { title: string; url: string; route?: string }) => open(pageTabOf(page)), [open]);
  const openProposalTab = useCallback((proposal: Proposal) => open(proposalTabOf(proposal)), [open]);
  const openFileTab = useCallback((file: { chat: string; path: string; line: number }) => open(fileTabOf(file)), [open]);
  const openArtifactTab = useCallback((artifact: { chat: string; path: string; title: string; shape: ArtifactTabShape }) => open(artifactTabOf(artifact)), [open]);
  const openKind = useCallback((kind: ViewTabKind.Swipes | ViewTabKind.Projects) => open(kind === ViewTabKind.Swipes ? swipesTab() : projectsTab()), [open]);

  const activeTab = useMemo(() => state.tabs.find((tab) => tab.id === state.active) ?? null, [state.tabs, state.active]);

  const value = useMemo<ViewTabsCtx>(
    () => ({
      state,
      activeTab,
      chatViews,
      draggedWidth,
      setDraggedWidth,
      setChatViews,
      open,
      openPageTab,
      openProposalTab,
      openFileTab,
      openArtifactTab,
      openKind,
      select,
      close,
      reopen,
      flip
    }),
    [state, activeTab, chatViews, draggedWidth, open, openPageTab, openProposalTab, openFileTab, openArtifactTab, openKind, select, close, reopen, flip]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
