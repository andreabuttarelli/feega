import type { DiffView } from '../host/ai/agent-session';
import type { Component, ComponentProps, Snippet } from 'svelte';
import type { AgentDef } from '../agents/agent-def';
import type AiPanel from './AiPanel.svelte';
import type { ChatState } from './ai-state.svelte';
import type { HomeChat } from './home/home-chat';
import ChatFace from './ChatFace.svelte';
import ControlsFace from './ControlsFace.svelte';
import CommentsFace from './CommentsFace.svelte';
import FirstRunFace from './FirstRunFace.svelte';
import { ChangesTab, DesignsTab, FlowsTab } from './lazy-screens';
import Frame from '@lucide/svelte/icons/frame';
import Blocks from '@lucide/svelte/icons/blocks';
import StudioTab from './StudioTab.svelte';
import SwipesFace from './SwipesFace.svelte';
import { SideTab } from './chat-layout';
import { SwitchMode } from './editor-mode';
import Database from '@lucide/svelte/icons/database';
import FileText from '@lucide/svelte/icons/file-text';
import File from '@lucide/svelte/icons/file';
import GitCompare from '@lucide/svelte/icons/git-compare';
import Columns2 from '@lucide/svelte/icons/columns-2';
import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
import Newspaper from '@lucide/svelte/icons/newspaper';
import Palette from '@lucide/svelte/icons/palette';
import Workflow from '@lucide/svelte/icons/workflow';

export enum Face {
  Chat = 'chat',
  Comments = 'comments',
  Controls = 'controls',
  Swipes = 'swipes',
  FirstRun = 'first run'
}

export type FaceProps = {
  def: AgentDef;
  store: ChatState | null;
  controls?: Snippet<[Snippet]>;
  comments?: Snippet;
  oncloseface?: () => void;
  shared: { home?: HomeChat } & Pick<ComponentProps<typeof AiPanel>, 'context' | 'focusTick' | 'onclearcontext' | 'tohost' | 'capture' | 'onconnect' | 'opening' | 'greeting' | 'offer'> & { onsee: (diffs: DiffView[]) => void };
};

export const FACES: Record<Face, Component<FaceProps>> = {
  [Face.Chat]: ChatFace,
  [Face.Comments]: CommentsFace,
  [Face.Controls]: ControlsFace,
  [Face.Swipes]: SwipesFace,
  [Face.FirstRun]: FirstRunFace
};

export const column = $state<{ face: Face }>({ face: Face.Chat });

export const showFace = (face: Face) => {
  column.face = face;
};

export type TabKind = { label: string; icon: Component<{ size?: number }>; mode: SwitchMode | null; view: Component | null };

export const TABS: Record<SideTab, TabKind> = {
  [SideTab.Designs]: { label: 'designs', icon: Frame, mode: SwitchMode.Designs, view: DesignsTab },
  [SideTab.Page]: { label: 'page', icon: File, mode: SwitchMode.Design, view: null },
  [SideTab.Map]: { label: 'app flows', icon: Workflow, mode: SwitchMode.Flows, view: FlowsTab },
  [SideTab.Boards]: { label: 'boards', icon: LayoutDashboard, mode: SwitchMode.Boards, view: null },
  [SideTab.DesignSystem]: { label: 'design system', icon: Palette, mode: SwitchMode.DesignSystem, view: null },
  [SideTab.Data]: { label: 'data', icon: Database, mode: SwitchMode.Data, view: null },
  [SideTab.Document]: { label: 'document', icon: FileText, mode: null, view: null },
  [SideTab.Changes]: { label: 'changes', icon: GitCompare, mode: SwitchMode.Changes, view: null },
  [SideTab.Compare]: { label: 'compare', icon: Columns2, mode: null, view: null },
  [SideTab.Studio]: { label: 'studio', icon: Newspaper, mode: SwitchMode.Cms, view: StudioTab },
  [SideTab.Plugin]: { label: 'plugin', icon: Blocks, mode: null, view: null }
};

export { askFromApp as FEEGO_CAN_ASK_FROM_THE_APP } from './feego-asks.svelte';
