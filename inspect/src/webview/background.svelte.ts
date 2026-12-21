import { ToView, type HostMessage, type ViewMessage } from '../messages';
import type { RoutineRow } from '../host/routines/rows';
import { ai } from './ai-state.svelte';
import { backgroundWatch, type BackgroundItem } from './background-agents';
import { roster } from './roster.svelte';

export const background = $state<{ routines: RoutineRow[] }>({ routines: [] });

export const backgroundPorts: { send: (message: HostMessage) => void; show: (item: BackgroundItem) => void } = { send: () => undefined, show: () => undefined };

export function backgroundHeard(message: ViewMessage) {
  if (message.kind === ToView.Routines) {
    background.routines = message.routines;
  }
}

const watched = backgroundWatch(Date.now);

export const backgroundItems = (): BackgroundItem[] =>
  watched.update({ subagents: ai.subagents, runs: ai.runs, routines: background.routines, chats: ai.chats, activeChat: ai.chat, names: Object.fromEntries(roster.defs.map((def) => [def.slug, def.name])) });
