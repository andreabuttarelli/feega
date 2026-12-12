import { ToHost, type ChatRow, type HostMessage } from '../messages';
import type { AgentDef } from '../agents/agent-def';

export function openAgent(def: AgentDef, chats: ChatRow[], tohost: (message: HostMessage) => void) {
  const latest = chats.filter((chat) => chat.slug === def.slug).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  if (latest) {
    tohost({ kind: ToHost.AiOpen, chat: latest.id });
    return;
  }
  tohost({ kind: ToHost.AiStart, agent: def.provider as never, slug: def.slug });
}
