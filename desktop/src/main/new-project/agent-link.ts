import { machineEnv } from '../../../../inspect/src/host/agents';
import { acpAgents, launchOf, usesGateway, type AcpId } from '../../../../inspect/src/host/ai/acp-agents';
import { adapters, runNpm } from '../../../../inspect/src/host/ai/adapters';
import type { Launch } from '../../../../inspect/src/host/ai/agent-session';
import { adapterDirOf } from '../../../../inspect/src/host/node-platform';
import { FailReason, type DetectedAgent } from '../../../../packages/home-ui/src/new-project/model';
import { AgentFailure } from './agent-turn';

export type AgentLink = {
  installed: () => DetectedAgent[];
  connected: () => AcpId | null;
  launch: () => Promise<Launch>;
};

const installedAgents = () => acpAgents(machineEnv()).filter((agent) => agent.installed && !usesGateway(agent.id));

export const agentLink = (env: NodeJS.ProcessEnv): AgentLink => {
  const bridge = adapters({ dir: adapterDirOf(env), node: { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' } }, npm: runNpm });

  const connected = (): AcpId | null => installedAgents()[0]?.id ?? null;

  return {
    installed: () => installedAgents().map(({ id, label }) => ({ id, label })),
    connected,
    launch: async () => {
      const id = connected();
      if (id === null) {
        throw new AgentFailure(FailReason.AgentGone);
      }
      const direct = launchOf(id);
      if (direct) {
        return direct;
      }
      try {
        if (!bridge.ready(id)) {
          await bridge.install(id);
        }

        return bridge.launch(id);
      } catch {
        throw new AgentFailure(FailReason.AgentGone);
      }
    }
  };
};
