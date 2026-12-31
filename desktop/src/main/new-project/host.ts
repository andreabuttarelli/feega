import { nodePorts } from '../../../../cli/lib/scaffold/node-ports';
import type { Catalog } from '../../../../packages/library/src/catalog';
import { voiceEngine } from '../../../../inspect/src/host/dictation/voice-engine';
import { dictationDirOf } from '../../../../inspect/src/host/node-platform';
import { openAcpAgent } from '../../../../inspect/src/host/ai/acp-session';
import { looksFor } from '../../../../packages/home-ui/src/new-project/scripted';
import { canSignIn, signIn } from './agent-auth';
import { agentLink } from './agent-link';
import { agentTurn, reasonOf, type AgentTurn } from './agent-turn';
import { ASK_TIMEOUT_MS, askPrompt } from './ask-prompt';
import { Channel, type AskOutcome } from '../types';
import { FailReason } from '../../../../packages/home-ui/src/new-project/model';
import { builder } from './builder';
import { bringProject } from '../bring';
import { runGit } from '../clone';
import type { OpenAnswer } from '../../../../inspect/src/webview/home/home-bridge';
import { registerNewProject, type NewProjectPush } from './ipc';
import { freeFolder } from './fresh-folder';
import { homeVoice, type HomeVoiceDeps } from './home-voice';
import { lookMaker } from './look-maker';

export type NewProjectHostDeps = {
  preferred: () => string | null;
  env: NodeJS.ProcessEnv;
  catalog: () => Promise<Catalog>;
  open: (dir: string) => void;
  documents: string;
  reveal: (dir: string) => OpenAnswer | Promise<OpenAnswer>;
  isOpen: (dir: string) => boolean;
  handle: Parameters<typeof registerNewProject>[0];
  push: (message: NewProjectPush, from: unknown) => void;
  dictationApp: string | undefined;
  sayVoice: HomeVoiceDeps['say'];
};

const LOOK_TIMEOUT_MS = 90_000;

const FIRST_LOOK = 0;

export function newProjectHost({ env, catalog, open, documents, reveal, isOpen, handle, push, preferred, dictationApp, sayVoice }: NewProjectHostDeps) {
  const link = agentLink(env, preferred);

  const turn: AgentTurn = async (prompt, signal) => agentTurn({ open: openAcpAgent, launch: await link.launch(), timeoutMs: LOOK_TIMEOUT_MS })(prompt, signal);

  homeVoice(handle, { engine: (post) => voiceEngine({ dir: dictationDirOf(env), app: dictationApp, post }), say: sayVoice });

  handle(Channel.AskAgent, async (_event, brief: never, text: never): Promise<AskOutcome> => {
    try {
      const launch = await link.launch();

      return { kind: 'reply', text: await agentTurn({ open: openAcpAgent, launch, timeoutMs: ASK_TIMEOUT_MS })(askPrompt(brief, text), new AbortController().signal) };
    } catch (error) {
      const agent = link.installed().find((one) => one.id === link.connected());

      return reasonOf(error) === FailReason.NotSignedIn && agent ? { kind: 'signed-out', label: agent.label } : { kind: 'none' };
    }
  });

  handle(Channel.SignInAgent, async () => {
    const id = link.connected();

    return id !== null && canSignIn(id) && (await signIn(id, env));
  });

  registerNewProject(handle, {
    maker: lookMaker({ turn, clean: (request) => looksFor(request.text, FIRST_LOOK)[FIRST_LOOK] }),
    builder: builder({ catalog, ports: nodePorts, agent: link.connected, open }),
    agents: link.installed,
    bring: (ask, onLine, signal) => bringProject(ask, { documents, git: runGit, ports: nodePorts, catalog, open: reveal, isOpen }, onLine, signal),
    freeFolder: (parent, text) => freeFolder(parent || documents, text),
    push
  });
}
