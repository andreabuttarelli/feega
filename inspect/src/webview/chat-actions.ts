import { ToHost, type HostMessage } from '../messages';
import type { AgentDef } from '../agents/agent-def';
import { startAgent } from './agent-open';
import { ai, chatState, claim, forget, type ChatState } from './ai-state.svelte';

export const speakingFor = (store: ChatState, tohost: (message: HostMessage) => void) => (message: HostMessage) => tohost(store === ai ? message : ({ ...message, request: claim(store) } as HostMessage));

export const openIn = (store: ChatState, tohost: (message: HostMessage) => void, chat: string) => speakingFor(store, tohost)({ kind: ToHost.AiOpen, chat });

export const freshIn = (store: ChatState, tohost: (message: HostMessage) => void, def: AgentDef) => startAgent(def, speakingFor(store, tohost), store, { newChat: true });

export function freshBeside(tohost: (message: HostMessage) => void, def: AgentDef, preferred: string, onborn: (chat: string) => void) {
  const store = chatState();
  const send = (message: HostMessage) =>
    tohost({
      ...message,
      request: claim(store, (chat) => {
        forget(store);
        onborn(chat);
      })
    } as HostMessage);

  startAgent(def, send, store, { newChat: true, preferred });
}
