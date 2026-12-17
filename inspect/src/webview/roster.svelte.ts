import { ToView, type ViewMessage } from '../messages';
import type { AgentDef } from '../agents/agent-def';
import { lookBook } from './look-book.svelte';

export const roster = $state<{ defs: AgentDef[] }>({ defs: [] });

export function rosterHeard(message: ViewMessage) {
  if (message.kind === ToView.AgentDefs) {
    roster.defs = message.agents;
    lookBook.assignAgents(message.agents);
  }
}
