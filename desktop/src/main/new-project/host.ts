import { nodePorts } from '../../../../cli/lib/scaffold/node-ports';
import type { Catalog } from '../../../../packages/library/src/catalog';
import { openAcpAgent } from '../../../../inspect/src/host/ai/acp-session';
import { looksFor } from '../../../../packages/home-ui/src/new-project/scripted';
import { agentLink } from './agent-link';
import { agentTurn, type AgentTurn } from './agent-turn';
import { ASK_TIMEOUT_MS, askPrompt } from './ask-prompt';
import { Channel } from '../types';
import { builder } from './builder';
import { registerNewProject, type NewProjectPush } from './ipc';
import { lookMaker } from './look-maker';
import { SKIP_INSTALL_ENV, skippingInstall } from './skip-install';

export type NewProjectHostDeps = {
  preferred: () => string | null;
  env: NodeJS.ProcessEnv;
  catalog: () => Promise<Catalog>;
  open: (dir: string) => void;
  handle: Parameters<typeof registerNewProject>[0];
  push: (message: NewProjectPush) => void;
};

const LOOK_TIMEOUT_MS = 90_000;

const FIRST_LOOK = 0;

export function newProjectHost({ env, catalog, open, handle, push, preferred }: NewProjectHostDeps) {
  const link = agentLink(env, preferred);

  const turn: AgentTurn = async (prompt, signal) => agentTurn({ open: openAcpAgent, launch: await link.launch(), timeoutMs: LOOK_TIMEOUT_MS })(prompt, signal);

  handle(Channel.AskAgent, async (_event, brief: never, text: never) => {
    try {
      const launch = await link.launch();

      return await agentTurn({ open: openAcpAgent, launch, timeoutMs: ASK_TIMEOUT_MS })(askPrompt(brief, text), new AbortController().signal);
    } catch {
      return null;
    }
  });

  registerNewProject(handle, {
    maker: lookMaker({ turn, clean: (request) => looksFor(request.text, FIRST_LOOK)[FIRST_LOOK] }),
    builder: builder({ catalog, ports: process.env[SKIP_INSTALL_ENV] ? skippingInstall(process.env[SKIP_INSTALL_ENV], nodePorts) : nodePorts, agent: link.connected, open }),
    agents: link.installed,
    push
  });
}
