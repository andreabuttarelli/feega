import type { Component, ComponentProps } from 'svelte';
import type { AgentDef } from '../agents/agent-def';
import type AiPanel from './AiPanel.svelte';
import type { ChatState } from './ai-state.svelte';
import ChatFace from './ChatFace.svelte';
import ControlsFace from './ControlsFace.svelte';
import FirstRunFace from './FirstRunFace.svelte';
import SwipesFace from './SwipesFace.svelte';
import { SideTab } from './chat-layout';
import { SwitchMode } from './editor-mode';

export enum Face {
  Chat = 'chat',
  Controls = 'controls',
  Swipes = 'swipes',
  FirstRun = 'first run'
}

export type FaceProps = {
  def: AgentDef;
  store: ChatState | null;
  shared: Pick<ComponentProps<typeof AiPanel>, 'context' | 'focusTick' | 'onclearcontext' | 'tohost' | 'capture' | 'onconnect' | 'opening' | 'greeting' | 'offer'>;
};

export const FACES: Record<Face, Component<FaceProps>> = {
  [Face.Chat]: ChatFace,
  [Face.Controls]: ControlsFace,
  [Face.Swipes]: SwipesFace,
  [Face.FirstRun]: FirstRunFace
};

export const column = $state<{ face: Face }>({ face: Face.Chat });

export const showFace = (face: Face) => {
  column.face = face;
};

export type TabKind = { label: string; mode: SwitchMode | null; view: Component | null };

export const TABS: Record<SideTab, TabKind> = {
  [SideTab.Page]: { label: 'page', mode: SwitchMode.Design, view: null },
  [SideTab.Design]: { label: 'one design', mode: null, view: null },
  [SideTab.Map]: { label: 'map', mode: SwitchMode.Flows, view: null }
};
