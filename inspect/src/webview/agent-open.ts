import { ToHost, type ChatRow, type HostMessage } from '../messages';
import type { AgentDef } from '../agents/agent-def';
import { ai, type ChatState } from './ai-state.svelte';

export const latestOf = (chats: ChatRow[], slug: string): ChatRow | undefined => chats.filter((chat) => chat.slug === slug).sort((a, b) => b.updatedAt - a.updatedAt)[0];

export function openAgent(def: AgentDef, chats: ChatRow[], tohost: (message: HostMessage) => void, store: ChatState = ai) {
  const latest = latestOf(chats, def.slug);
  if (latest) {
    tohost({ kind: ToHost.AiOpen, chat: latest.id });
    return;
  }
  store.agent = def.provider;
  tohost({ kind: ToHost.AiStart, agent: def.provider as never, slug: def.slug });
}
