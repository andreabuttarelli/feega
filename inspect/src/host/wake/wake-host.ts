import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createVariant, discardVariant, overridesOf } from '../../../../packages/source-map/src/variants-store';
import { DEFAULT_AGENTS, type AgentDef } from '../../agents/agent-def';
import { machineEnv } from '../agents';
import { loadAgents } from '../agent-files';
import { Reach } from '../../agents/agent-state';
import { reachRefusal } from '../agent-reach';
import { AcpId, acpAgents, launchOf } from '../ai/acp-agents';
import { adapters, runNpm } from '../ai/adapters';
import { openAcpAgent } from '../ai/acp-session';
import { editorMcp } from '../ai/editor-mcp';
import { memoryFor } from '../memory/memory-files';
import { standingFor } from '../goals/standing';
import { Attach, startDev } from '../dev-server';
import { runnerOf } from '../git-runner';
import { InstallPolicy } from '../install-policy';
import { adapterDirOf } from '../node-platform';
import { dataAgent } from '../data/data-agent';
import { dataFacts } from '../data/data-agent-host';
import { listProposals, saveProposal } from '../proposals/proposal-store';
import { signalKey, type ProposalRequest } from '../signals/gate';
import { scan } from '../signals/scan';
import { projectFacts } from '../signals/signal-facts';
import { loadSignals, saveSignals } from '../signals/signal-store';
import { parseSettings, type WakeSettings } from './settings';
import { approve, wake, type WakePorts, type WakeResult, type WorkRequest } from './wake';
import { EDITOR_ONLY, askHost, signalOffer } from '../ask-first/ask-host';
import { execFile } from 'node:child_process';
import { announce } from './announce';
import { Os, type Exec } from './scheduler';
import { runStatus } from './run-status';
import { RUN_LIMIT_MS, fileLock } from './wake-lock';
import { ROUTINE_WAKE } from '../governance/spend';
import { storedSpend } from '../governance/spend-store';
import { promptOf, runAgent } from './wake-agent';
import { openFeegaRun } from './feega-run';
import type { GatewayAccess } from '../ai/credits-relay';
import { Agent, agentOf as makerAgentOf } from '../../../../src/lib/ai-models';

const NO_AGENT = (slug: string) => `No agent ${slug} in this project.`;
const NOT_INSTALLED = (provider: string) => `${provider} is not installed.`;

export const SETTINGS_FILE = join('.feega', 'signals', 'wake.json');

export const settingsStore = (root: string) => ({
  load: async () => parseSettings(await readFile(join(root, SETTINGS_FILE), 'utf8').catch(() => '')),
  save: async (settings: WakeSettings) => {
    await mkdir(dirname(join(root, SETTINGS_FILE)), { recursive: true });
    await writeFile(join(root, SETTINGS_FILE), `${JSON.stringify(settings, null, 2)}\n`);
  }
});

const execProgram: Exec = (command, args, env) => new Promise((resolve, reject) => execFile(command, args, { env: { ...process.env, ...env } }, (error) => (error ? reject(error) : resolve())));

export type WakeHost = { root: string; launcher: string; env: NodeJS.ProcessEnv; now?: () => number; runId?: string; gateway?: () => Promise<GatewayAccess | null> };

async function due(root: string): Promise<ProposalRequest[]> {
  const known = await loadSignals(root);
  if (!known.baseline) {
    return [];
  }
  const git = runnerOf('git');
  await scan(root, (baseline) => projectFacts({ root, routes: async () => baseline?.routes ?? [], git, now: Date.now }, baseline));

  return (await loadSignals(root)).pending;
}

async function settle(root: string, request: ProposalRequest): Promise<void> {
  const state = await loadSignals(root);
  const key = signalKey(request.signal);

  await saveSignals(root, { ...state, pending: state.pending.filter((p) => signalKey(p.signal) !== key) });
}

async function startServer(root: string, launcher: string): Promise<() => void> {
  const hooks = { log: () => undefined, installing: () => undefined, waiting: () => undefined, spawned: () => undefined, declined: () => undefined, install: InstallPolicy.Skip, signal: new AbortController().signal };
  const started = await startDev(root, launcher, hooks, '', Attach.IfRunning);
  if ('refused' in started) {
    throw new Error(started.refused);
  }

  return () => (started.attached ? undefined : started.stop());
}

async function agentOf(root: string, slug: string): Promise<AgentDef> {
  const found = [...(await loadAgents(root)), ...DEFAULT_AGENTS].find((agent) => agent.slug === slug);
  if (!found) {
    throw new Error(NO_AGENT(slug));
  }

  return found;
}

async function launchFor(provider: AcpId, env: NodeJS.ProcessEnv) {
  if (!acpAgents(machineEnv()).find((agent) => agent.id === provider)?.installed) {
    throw new Error(NOT_INSTALLED(provider));
  }
  const spec = launchOf(provider);
  return spec ?? bridged(provider, env);
}

async function bridged(provider: AcpId, env: NodeJS.ProcessEnv) {
  const bridge = adapters({ dir: adapterDirOf(env), node: { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' } }, npm: runNpm });
  if (!bridge.ready(provider)) {
    await bridge.install(provider);
  }

  return bridge.launch(provider);
}

const own = async (provider: AcpId, env: NodeJS.ProcessEnv) => ({ launch: await launchFor(provider, env), close: () => undefined });

const soldModel = (model: string | undefined): string | undefined => (model && makerAgentOf(model) === Agent.ClaudeCode ? model : undefined);

export function wakePorts({ root, launcher, env, now = Date.now, runId, gateway }: WakeHost): WakePorts {
  const git = runnerOf('git');
  const budget = storedSpend(() => root, now);
  const standing = standingFor(() => root);

  return {
    project: root.split(/[\\/]/).pop() ?? root,
    settings: settingsStore(root),
    run: runStatus(root),
    announce: (proposal, delivery) => announce({ os: process.platform as Os, root, exec: execProgram }, proposal, delivery).catch(() => undefined),
    lock: fileLock(root, now),
    data: () => {
      const facts = dataFacts(root);

      return dataAgent({ project: root.split(/[\\/]/).pop() ?? root, ...facts, existing: () => listProposals(root), save: (proposal) => saveProposal(root, proposal), now: () => new Date(now()).toISOString(), newId: () => randomUUID().slice(0, 8) });
    },
    due: () => due(root),
    ask: async (request) => void (await askHost({ root: () => root, run: EDITOR_ONLY, now }).propose(signalOffer(request))),
    settle: (request) => settle(root, request),
    server: { start: () => startServer(root, launcher) },
    variants: {
      create: async (name, route) => (await createVariant(root, { name, routes: [route] })).id,
      changed: async (id) => (await overridesOf(root, id)).length > 0,
      discard: (id) => discardVariant(root, id)
    },
    tree: async () => `${(await git.run(root, ['rev-parse', 'HEAD'])).out.toString('utf8')}${(await git.run(root, ['status', '--porcelain'])).out.toString('utf8')}`,
    start: (agent) => reachRefusal(root, agent, Reach.StartsAlone),
    spend: { admit: async (role, routine = ROUTINE_WAKE) => budget.admit({ agent: runId ? AcpId.Feega : (await agentOf(root, role)).provider, routine }) },
    agent: {
      run: async (job) => {
        const def = await agentOf(root, job.request.agent);
        const provider = runId ? AcpId.Feega : (job.provider ?? def.provider);
        const { launch, close } = runId ? await openFeegaRun({ runId, gateway, adapter: () => bridged(AcpId.Claude, env) }) : await own(provider as AcpId, env);
        const prompt = promptOf(def.instructions, job, await memoryFor(root, def.slug), await standing());

        try {
          return await runAgent({ open: openAcpAgent, launch, mcp: [editorMcp(launcher, root, 'wake')], root, timeoutMs: RUN_LIMIT_MS, tokenCap: job.tokenCap, spent: (tokens) => budget.spent({ agent: provider, routine: job.routine ?? ROUTINE_WAKE }, tokens), onUsage: job.onUsage, model: runId ? soldModel(job.model) : job.model }, prompt);
        } finally {
          close();
        }
      }
    },
    save: (proposal) => saveProposal(root, proposal),
    now: () => new Date(now()).toISOString(),
    newId: () => randomUUID().slice(0, 8)
  };
}

export const wakeOnce = (host: WakeHost): Promise<WakeResult> => wake(wakePorts(host));

export const approveWake = (host: WakeHost, request: WorkRequest): Promise<unknown> => approve(wakePorts(host), request);
