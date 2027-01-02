import { ToHost, type ChatRow, type HostMessage } from '../messages';
import type { AgentDef } from '../agents/agent-def';
import { QUICK_ASK_SLUG } from '../agents/agent-def';
import { ai, type ChatState } from './ai-state.svelte';
import { startingAgent } from './ai-view';
import { openChats } from './open-chats.svelte';

const OTHER_PROJECT = 'away:';

const belongs = (chat: ChatRow, slug: string) => !chat.id.startsWith(OTHER_PROJECT) && (chat.slug === slug || (chat.slug === null && slug === QUICK_ASK_SLUG));

export const latestOf = (chats: ChatRow[], slug: string): ChatRow | undefined => chats.filter((chat) => belongs(chat, slug)).sort((a, b) => b.updatedAt - a.updatedAt)[0];

export const mainInstead = (chats: ChatRow[], beside: ReadonlySet<string>, kept: string | null | undefined): ChatRow | undefined => {
  const free = chats.filter((chat) => !beside.has(chat.id));

  return free.find((chat) => chat.id === kept) ?? latestOf(free, QUICK_ASK_SLUG);
};

export function openAgent(def: AgentDef, chats: ChatRow[], tohost: (message: HostMessage) => void, store: ChatState = ai) {
  const latest = latestOf(openChats.free(chats, store.chat), def.slug);
  if (latest) {
    tohost({ kind: ToHost.AiOpen, chat: latest.id });
    return;
  }
  startAgent(def, tohost, store);
}

export function startAgent(def: AgentDef, tohost: (message: HostMessage) => void, store: ChatState, { newChat = false, preferred = def.provider }: { newChat?: boolean; preferred?: string } = {}) {
  const agent = startingAgent(preferred, ai.agents);
  store.agent = agent;
  tohost({ kind: ToHost.AiStart, agent: agent as never, slug: def.slug, ...(newChat && { newChat: true as const }) });
}
