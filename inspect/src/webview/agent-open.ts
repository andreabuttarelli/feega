import { ToHost, type ChatRow, type HostMessage } from '../messages';
import type { AgentDef } from '../agents/agent-def';
import { QUICK_ASK_SLUG } from '../agents/agent-def';
import { ai, type ChatState } from './ai-state.svelte';
import { startingAgent } from './ai-view';
import { openChats } from './open-chats.svelte';
import { joinGroup } from './chat-rail.svelte';

const belongs = (chat: ChatRow, slug: string) => chat.slug === slug || (chat.slug === null && slug === QUICK_ASK_SLUG);

export const latestOf = (chats: ChatRow[], slug: string): ChatRow | undefined => chats.filter((chat) => belongs(chat, slug)).sort((a, b) => b.updatedAt - a.updatedAt)[0];

export function openAgent(def: AgentDef, chats: ChatRow[], tohost: (message: HostMessage) => void, store: ChatState = ai) {
  const latest = latestOf(openChats.free(chats, store.chat), def.slug);
  if (latest) {
    joinGroup(latest.id, store.chat);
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
