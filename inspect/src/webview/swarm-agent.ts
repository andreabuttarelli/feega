import { ToHost, type HostMessage } from '../messages';
import { mcpPilot, type McpPilot } from '../swarm/mcp-pilot';
import type { LivePersona, Result } from '../swarm/types';

export type AgentLink = { pilot: McpPilot; begin: (personas: LivePersona[]) => void; finish: (result: Result) => void; stop: () => void };

export function agentLink(toHost: (message: HostMessage) => void): AgentLink {
  const pilot = mcpPilot((turn) => toHost({ kind: ToHost.SwarmTurn, turn }));

  return {
    pilot,
    begin: (personas) => toHost({ kind: ToHost.SwarmBegin, personas }),
    finish: (result) => toHost({ kind: ToHost.SwarmFinish, result }),
    stop: () => (pilot.release(), toHost({ kind: ToHost.SwarmStop }))
  };
}
