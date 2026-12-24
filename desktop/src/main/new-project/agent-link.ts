import { machineEnv } from '../../../../inspect/src/host/agents';
import { AcpId, acpAgents, launchOf, usesGateway } from '../../../../inspect/src/host/ai/acp-agents';
import { adapters, runNpm } from '../../../../inspect/src/host/ai/adapters';
import type { Launch } from '../../../../inspect/src/host/ai/agent-session';
import { adapterDirOf } from '../../../../inspect/src/host/node-platform';
import { FailReason, type DetectedAgent } from '../../../../packages/home-ui/src/new-project/model';
import type { AgentChoice, AgentMore } from '../types';
import { AgentFailure } from './agent-turn';

export type AgentLink = {
  installed: () => DetectedAgent[];
  connected: () => AcpId | null;
  launch: () => Promise<Launch>;
};

const installedAgents = () => acpAgents(machineEnv()).filter((agent) => agent.installed && !usesGateway(agent.id));

const CHOICES_MEMO_MS = 30_000;

const OFFERED_TO_INSTALL = [AcpId.Claude, AcpId.Codex, AcpId.Gemini, AcpId.OpenCode];

let choices: AgentChoice[] = [];
let more: AgentMore[] = [];
let choicesAt = 0;

const refreshed = () => {
  if (Date.now() - choicesAt <= CHOICES_MEMO_MS) {
    return;
  }
  const all = acpAgents(machineEnv());
  choices = all.filter((agent) => agent.installed && !usesGateway(agent.id)).map(({ id, label }) => ({ id, label }));
  more = all.filter((agent) => !agent.installed && OFFERED_TO_INSTALL.includes(agent.id)).map(({ id, label, install }) => ({ id, label, install }));
  choicesAt = Date.now();
};

export const agentChoices = (): AgentChoice[] => {
  refreshed();

  return choices;
};

export const moreAgents = (): AgentMore[] => {
  refreshed();

  return more;
};

export const agentLink = (env: NodeJS.ProcessEnv, preferred: () => string | null = () => null): AgentLink => {
  const bridge = adapters({ dir: adapterDirOf(env), node: { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' } }, npm: runNpm });

  const connected = (): AcpId | null => {
    const found = installedAgents();

    return (found.find((agent) => agent.id === preferred()) ?? found[0])?.id ?? null;
  };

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
