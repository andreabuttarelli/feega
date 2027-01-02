import { randomUUID } from 'node:crypto';
import { costStore } from '../usage/cost-ledger';
import type { UseGroup, UsePeriod } from '../usage/credit-use';
import { usageDesk, UsageScope } from '../usage/usage-desk';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ToHost, ToView, type AiCredits, type Authored, type HostMessage, type ViewMessage } from '../../messages';
import { machineEnv, type AgentEnv } from '../agents';
import type { Transport } from '../platform';
import { acpAgents, AcpId, billingOf } from './acp-agents';
import { openAcpAgent } from './acp-session';
import { smokeTest } from './adapter-smoke';
import { adapters, npmBundledCli, npmVersions, runNpm, type Adapters } from './adapters';
import type { OpenAgent } from './agent-session';
import { aiChat, StartKind } from './ai-chat';
import { hasCompaction } from './auto-compact';
import type { GatewayAccess } from './credits-relay';
import { codexListed } from './listed-models';
import { Policy } from './permission-policy';

const IDLE_MS = 10 * 60_000;
const ADAPTER_DIR = 'feega-adapters';
const HOME_AGENT_DIR = 'feega-home-agent';

const emptyFolder = (): string => {
  const dir = join(tmpdir(), HOME_AGENT_DIR);
  mkdirSync(dir, { recursive: true });

  return dir;
};

const HOME_AI_KINDS = new Set<ToHost>([
  ToHost.AiList,
  ToHost.AiStart,
  ToHost.AiWake,
  ToHost.AiSwitch,
  ToHost.AiConfig,
  ToHost.UsageOpen
]);

export enum HomeAiMode {
  Full = 'full',
  ListOnly = 'list-only'
}

export type HomeAccount = {
  gateway: () => Promise<GatewayAccess | null>;
  credits: () => Promise<AiCredits | null>;
  creditUse?: (by: UseGroup) => Promise<UsePeriod[]>;
};

export type HomeAiDeps = {
  keeper?: string;
  account?: HomeAccount;
  adapterDir?: string;
  root?: string;
  env?: () => AgentEnv;
  open?: OpenAgent;
  adapters?: Adapters;
  mode?: HomeAiMode;
  post: (message: ViewMessage) => unknown;
};

export type HomeAi = {
  handles: (message: HostMessage) => boolean;
  hear: (message: HostMessage) => Promise<void> | void;
  stop: () => Promise<void>;
};

const NO_IMAGES = {
  save: async () => [],
  read: async () => null,
  release: async () => undefined,
  trim: async () => undefined
};

const REFUSABLE_KINDS = new Set<ToHost>([ToHost.AiStart, ToHost.AiAdopt, ToHost.AiSend]);

function listOnlyAi(env: () => AgentEnv, post: (message: ViewMessage) => unknown): HomeAi {
  let stopped = false;

  return {
    handles: (message) => message.kind === ToHost.AiList,
    hear: (message) => {
      if (stopped || message.kind !== ToHost.AiList) {
        return;
      }
      const found = env();
      const agents = acpAgents({ ...found, feega: found.onlyFeega === true }).map((agent) => ({ ...agent, compacts: hasCompaction(agent.id), failing: false, billing: billingOf(agent.id) }));
      post({ kind: ToView.AiPolicy, policy: Policy.Auto });
      post({ kind: ToView.AiAgents, agents });
      post({ kind: ToView.AiChats, chats: [], active: null });
    },
    stop: async () => {
      stopped = true;
    }
  };
}

export function homeAi(deps: HomeAiDeps): HomeAi {
  const env = deps.env ?? (() => machineEnv());
  if (deps.mode === HomeAiMode.ListOnly) {
    return listOnlyAi(env, deps.post);
  }
  let stopped = false;
  let feegaOn = false;
  let chosen: AcpId | null = null;
  let policy = Policy.Auto;

  const credits = async (): Promise<AiCredits | null> => {
    const found = (await deps.account?.credits().catch(() => null)) ?? null;
    feegaOn = found?.enabled === true;

    return found;
  };

  const homeEnv = (): AgentEnv => {
    const found = env();

    return { ...found, feega: found.onlyFeega === true || feegaOn };
  };

  const root = deps.root ?? emptyFolder();
  const installed = deps.adapters ?? adapters({
    dir: deps.adapterDir ?? join(tmpdir(), ADAPTER_DIR),
    node: { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' } },
    npm: runNpm,
    smoke: smokeTest,
    published: npmVersions,
    bundledCli: npmBundledCli,
    updates: () => true
  });

  const costs = costStore();
  const ai = aiChat({
    costs,
    ...(deps.keeper && { keeper: deps.keeper }),
    idleMs: IDLE_MS,
    root: () => root,
    env: homeEnv,
    gateway: deps.account?.gateway,
    credits,
    open: deps.open ?? openAcpAgent,
    listed: (agent) => (agent === AcpId.Codex ? codexListed() : null),
    confirm: async () => false,
    view: () => null,
    where: (dir) => `project: ${dir}`,
    adapters: installed,
    post: (message) => {
      if (!stopped) {
        deps.post(message);
      }
    },
    write: async () => undefined,
    record: async () => undefined,
    policy: { get: () => policy, set: (next) => (policy = next) },
    store: { load: () => [], save: () => undefined },
    images: NO_IMAGES,
    now: Date.now,
    newId: randomUUID,
    created: () => undefined,
    configured: () => undefined,
    mcp: () => [],
    agents: async () => [],
    alerts: { raise: async () => undefined, clear: () => undefined }
  });

  const showUsage = usageDesk({
    post: (message) => stopped || deps.post(message),
    scope: () => (env().onlyFeega ? UsageScope.Credits : UsageScope.Own),
    costs: () => costs.totals(),
    tokens: () => costs.tokens(),
    quotas: () => ai.quotas(),
    use: async (by) => {
      const periods = await deps.account?.creditUse?.(by);

      return periods ? { by, periods } : null;
    }
  });

  const handles = (message: HostMessage): boolean => HOME_AI_KINDS.has(message.kind);

  const feegaReady = async (): Promise<void> => {
    if (chosen === AcpId.Feega && !feegaOn) {
      await credits();
    }
  };

  const hear = (message: HostMessage): Promise<void> | void => {
    if (stopped) {
      return;
    }
    if (message.kind === ToHost.AiStart || message.kind === ToHost.AiSwitch) {
      chosen = message.agent;
    }
    if (message.kind === ToHost.UsageOpen) {
      ai.refreshProviders();
      return showUsage(message.period);
    }
    if (message.kind === ToHost.AiList) {
      ai.list(message.reason);
      return;
    }
    if (message.kind === ToHost.AiStart) {
      const author = (message as Authored).by?.userId;
      ai.hold(message.agent, null, message.request, undefined, message.newChat ? StartKind.NewChat : StartKind.Opening, author);
      return;
    }
    if (message.kind === ToHost.AiWake) {
      return feegaReady().then(() => ai.wake(message.chat, (message as Authored).by?.userId));
    }
    if (message.kind === ToHost.AiSwitch) {
      return feegaReady().then(() => ai.switchAgent(message.agent, message.chat, null, (message as Authored).by?.userId));
    }
    if (message.kind === ToHost.AiConfig) {
      return ai.setConfig(message.id, message.value, message.chat, (message as Authored).by?.userId);
    }
  };

  const stop = async () => {
    stopped = true;
    ai.close();
  };

  return { handles, hear, stop };
}

const isOpening = (message: HostMessage): message is Extract<HostMessage, { kind: ToHost.AiStart }> => message.kind === ToHost.AiStart && !message.newChat;

const askedAgain = (held: HostMessage[], message: HostMessage): number =>
  isOpening(message) ? held.findIndex((one) => isOpening(one) && one.slug === message.slug) : -1;

export function waitTransport(transport: Transport, ...homes: HomeAi[]) {
  const held: HostMessage[] = [];
  let waiting = true;
  let refused = false;
  let asked: HostMessage | null = null;
  let deliver: ((message: HostMessage) => void) | null = null;

  transport.receive((message) => {
    if (refused) {
      return;
    }
    if (deliver) {
      return deliver(message);
    }
    const home = waiting && homes.find((one) => one.handles(message));
    if (home) {
      asked = asked ?? (message.kind === ToHost.AiList ? message : null);
      void home.hear(message);
      return;
    }
    const earlier = askedAgain(held, message);
    if (earlier !== -1) {
      held.splice(earlier, 1);
    }
    held.push(message);
  });

  const handoff = async (): Promise<Transport> => {
    waiting = false;
    await Promise.all(homes.map((home) => home.stop()));

    return {
      send: (message) => transport.send(message),
      receive: (handle) => {
        queueMicrotask(() => {
          [...(asked ? [asked] : []), ...held.splice(0)].forEach(handle);
          deliver = handle;
        });
      }
    };
  };

  const refuse = async (reason: string): Promise<void> => {
    refused = true;
    await Promise.all(homes.map((home) => home.stop()));
    for (const message of held.splice(0)) {
      if (REFUSABLE_KINDS.has(message.kind)) {
        await transport.send({ kind: ToView.MessageRefused, of: message.kind, reason });
      }
    }
  };

  return { handoff, refuse };
}
