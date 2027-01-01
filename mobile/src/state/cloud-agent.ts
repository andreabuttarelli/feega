import { CLOUD_AGENT } from '../cloud/wake';
import { persisted } from '../persisted';
import { PlanState, type PlanRow, type Provider } from '../transport/types';
import { modelLine } from './new-chat';

const KEY = 'feega.cloud-agent';

export type CloudAccount = { agent: string; label: string };

export type CloudAgentState = { accounts: CloudAccount[]; chosen: string };

export enum AgentChoiceState {
  Included = 'included',
  Connected = 'connected',
  NotConnected = 'not-connected'
}

export type AgentChoice = { agent: string; label: string; state: AgentChoiceState };

const FIXED_AGENTS: readonly CloudAccount[] = [
  { agent: CLOUD_AGENT, label: 'Feega' },
  { agent: 'claude', label: 'Claude Code' },
  { agent: 'codex', label: 'Codex' },
  { agent: 'opencode', label: 'OpenCode' }
];

export type ProviderInput = {
  bound: boolean;
  moveProvider: string;
  cloudAgent: string | null;
  isNew: boolean;
  targetProvider: string;
  infoAgent: string;
};

const EMPTY: CloudAgentState = { accounts: [], chosen: CLOUD_AGENT };

let state: CloudAgentState = EMPTY;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

const publish = (next: CloudAgentState): void => {
  state = next;
  listeners.forEach((listener) => listener());
};

const parseState = (raw: string | null): CloudAgentState => {
  if (!raw) {
    return EMPTY;
  }

  try {
    const value = JSON.parse(raw) as Partial<CloudAgentState>;
    const accounts = Array.isArray(value.accounts)
      ? value.accounts.filter((one): one is CloudAccount => typeof one?.agent === 'string' && typeof one?.label === 'string')
      : [];
    const chosen = typeof value.chosen === 'string' ? value.chosen : CLOUD_AGENT;

    return { accounts, chosen };
  } catch {
    return EMPTY;
  }
};

const load = (): Promise<void> =>
  (loading ??= persisted
    .get(KEY)
    .then((text) => text !== null && publish(parseState(text)))
    .then(() => undefined)
    .catch(() => undefined));

const persist = async (next: CloudAgentState): Promise<void> => {
  publish(next);
  await persisted.set(KEY, JSON.stringify(next)).catch(() => undefined);
};

export const connectedOf = (rows: PlanRow[]): CloudAccount[] =>
  rows.filter((row) => row.state === PlanState.In).map(({ agent, label }) => ({ agent, label }));

export const activeAgent = (current: CloudAgentState): string =>
  current.accounts.some((one) => one.agent === current.chosen) ? current.chosen : CLOUD_AGENT;

export const agentChoices = (current: CloudAgentState): AgentChoice[] => {
  const connected = new Set(current.accounts.map((one) => one.agent));
  const fixedIds = new Set(FIXED_AGENTS.map((one) => one.agent));
  const fixed = FIXED_AGENTS.map((entry): AgentChoice => {
    if (entry.agent === CLOUD_AGENT) {
      return { ...entry, state: AgentChoiceState.Included };
    }

    return { ...entry, state: connected.has(entry.agent) ? AgentChoiceState.Connected : AgentChoiceState.NotConnected };
  });
  const extras = current.accounts
    .filter((one) => !fixedIds.has(one.agent))
    .map((one): AgentChoice => ({ ...one, state: AgentChoiceState.Connected }));

  return [...fixed, ...extras];
};

export const nextCloudAgent = (current: CloudAgentState, accounts: CloudAccount[], wanted?: string): CloudAgentState => {
  if (wanted && accounts.some((one) => one.agent === wanted)) {
    return { accounts, chosen: wanted };
  }

  const before = new Set(current.accounts.map((one) => one.agent));
  const added = accounts.find((one) => !before.has(one.agent));
  if (added) {
    return { accounts, chosen: added.agent };
  }

  const still = current.chosen === CLOUD_AGENT || accounts.some((one) => one.agent === current.chosen);

  return { accounts, chosen: still ? current.chosen : CLOUD_AGENT };
};

export const cloudStartLine = (current: CloudAgentState, providers: Provider[], last: Record<string, string>): string => {
  const agent = activeAgent(current);
  if (agent === CLOUD_AGENT) {
    return modelLine(CLOUD_AGENT, providers, last);
  }

  const account = current.accounts.find((one) => one.agent === agent);
  const name = account?.label ?? '';

  return [name, last[agent]].filter(Boolean).join(' · ');
};

export const chatProviderOf = (input: ProviderInput): string => {
  if (input.bound) {
    return input.moveProvider;
  }

  if (input.isNew && input.cloudAgent !== null) {
    return input.cloudAgent;
  }

  return (input.isNew ? input.targetProvider : input.infoAgent) ?? '';
};

export const cloudAgentState = (): CloudAgentState => state;

export const watchCloudAgent = (listener: () => void): (() => void) => {
  listeners.add(listener);
  void load();

  return () => void listeners.delete(listener);
};

export async function seenPlans(rows: PlanRow[], wanted?: string): Promise<void> {
  await load();
  await persist(nextCloudAgent(state, connectedOf(rows), wanted));
}

export async function chooseCloudAgent(agent: string): Promise<void> {
  await load();
  await persist({ ...state, chosen: agent });
}

export async function forgetCloudAgent(): Promise<void> {
  loading = Promise.resolve();
  publish(EMPTY);
  await persisted.remove(KEY).catch(() => undefined);
}
