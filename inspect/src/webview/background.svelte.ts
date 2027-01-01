import { ToView, type HostMessage, type ViewMessage } from '../messages';
import type { RoutineRow } from '../host/routines/rows';
import { nameOf, shownDefName } from './chat-face';
import { ai } from './ai-state.svelte';
import { backgroundWatch, type BackgroundItem } from './background-agents';
import { roster } from './roster.svelte';

export const background = $state<{ routines: RoutineRow[]; awake: string | null }>({ routines: [], awake: null });

export const backgroundPorts: { send: (message: HostMessage) => void; show: (item: BackgroundItem) => void } = { send: () => undefined, show: () => undefined };

export function backgroundHeard(message: ViewMessage) {
  if (message.kind === ToView.Routines) {
    background.routines = message.routines;
  }

  if (message.kind === ToView.Awake) {
    background.awake = message.machine;
  }
}

const watched = backgroundWatch(Date.now);

export const backgroundItems = (): BackgroundItem[] =>
  watched.update({ subagents: ai.subagents, commands: ai.commands, runs: ai.runs, routines: background.routines, chats: ai.chats, activeChat: ai.chat, names: Object.fromEntries(roster.defs.map((def) => [def.slug, (ai.chat && ai.chats.find((one) => one.id === ai.chat)?.slug === def.slug && nameOf(ai.chats, ai.chat)) || shownDefName(def)])) });
