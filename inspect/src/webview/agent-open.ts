import { ToHost, type ChatRow, type HostMessage } from '../messages';
import type { AgentDef } from '../agents/agent-def';
import { QUICK_ASK_SLUG } from '../agents/agent-def';
import { ai, type ChatState } from './ai-state.svelte';

const belongs = (chat: ChatRow, slug: string) => chat.slug === slug || (chat.slug === null && slug === QUICK_ASK_SLUG);

export const latestOf = (chats: ChatRow[], slug: string): ChatRow | undefined => chats.filter((chat) => belongs(chat, slug)).sort((a, b) => b.updatedAt - a.updatedAt)[0];

export function openAgent(def: AgentDef, chats: ChatRow[], tohost: (message: HostMessage) => void, store: ChatState = ai) {
  const latest = latestOf(chats, def.slug);
  if (latest) {
    tohost({ kind: ToHost.AiOpen, chat: latest.id });
    return;
  }
  store.agent = def.provider;
  tohost({ kind: ToHost.AiStart, agent: def.provider as never, slug: def.slug });
}
