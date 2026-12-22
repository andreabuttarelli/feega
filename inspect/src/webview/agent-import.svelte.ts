import { ToView, type ViewMessage } from '../messages';
import type { FoundView } from '../agents/agent-import/found';

export const agentImport = $state<{ found: FoundView[]; ignored: FoundView[]; asked: boolean }>({ found: [], ignored: [], asked: true });

export function agentImportHeard(message: ViewMessage) {
  if (message.kind === ToView.AgentsFound) {
    agentImport.found = message.found;
    agentImport.ignored = message.ignored ?? [];
    agentImport.asked = message.asked;
  }
}
