import { AiState, ToHost, type ChatRow, type HostMessage } from '../messages';
import { Policy } from '../host/ai/permission-policy';
import { ConfigCategory, type ConfigView } from '../host/ai/agent-session';
import type { AcpAgent, AcpId } from '../host/ai/acp-agents';
import type { HomeView } from './home/home-bridge';
import { defaultAgent } from './ai-view';

export const SEARCH_FROM_CHATS = 8;
export const MODELS_WAIT_MS = 15_000;
const MODELS_KEY = 'feega.models.of.';
const DEFAULT_CHAT_TITLE = 'new chat';

const TITLE_REWRITES: [RegExp, string][] = [[/^fixing \d+ problems? on \/$/i, 'fix the error on the home page']];

export function chatTitle(chat: Pick<ChatRow, 'title' | 'last'>): string | null {
  const own = chat.title.trim();
  const title = !own || own.toLowerCase() === DEFAULT_CHAT_TITLE ? (chat.last ?? '').trim() : own;
  if (!title) {
    return null;
  }

  return TITLE_REWRITES.find(([pattern]) => pattern.test(title))?.[1] ?? title;
}

export function menuChats(chats: ChatRow[], query: string): { id: string; title: string; row: ChatRow }[] {
  const needle = query.trim().toLowerCase();

  return chats
    .flatMap((row) => {
      const title = chatTitle(row);

      return title ? [{ id: row.id, title, row }] : [];
    })
    .filter((one) => one.title.toLowerCase().includes(needle));
}

export function rememberModels(agent: string, configs: ConfigView[]) {
  const kept = configs.filter((c) => c.category === ConfigCategory.Model || c.category === ConfigCategory.Effort);
  if (!kept.length) {
    return;
  }
  try {
    localStorage.setItem(MODELS_KEY + agent, JSON.stringify(kept));
  } catch {
    return;
  }
}

export function knownModels(agent: string | null): ConfigView[] {
  if (!agent) {
    return [];
  }
  try {
    return JSON.parse(localStorage.getItem(MODELS_KEY + agent) ?? '[]') as ConfigView[];
  } catch {
    return [];
  }
}

export function rememberChoice(agent: string, category: ConfigCategory, value: string) {
  const cached = knownModels(agent);
  if (!cached.length) {
    return;
  }
  const next = cached.map((one) => (one.category === category ? { ...one, current: value } : one));
  try {
    localStorage.setItem(MODELS_KEY + agent, JSON.stringify(next));
  } catch {
    return;
  }
}

export const PLAIN_MODELS: Record<string, { id: string; name: string }[]> = {
  claude: [
    { id: 'default', name: 'default' },
    { id: 'opus', name: 'opus' },
    { id: 'sonnet', name: 'sonnet' },
    { id: 'haiku', name: 'haiku' }
  ]
};

export const plainModels = (agent: string | null): { id: string; name: string }[] => (agent ? PLAIN_MODELS[agent] ?? [] : []);

export const matchModel = (values: { id: string; name: string }[], plain: string) => values.find((v) => v.id === plain || v.name.toLowerCase().includes(plain) || v.id.toLowerCase().includes(plain));

export const PLAIN_EFFORTS: { id: string; name: string }[] = [
  { id: 'low', name: 'low' },
  { id: 'medium', name: 'medium' },
  { id: 'high', name: 'high' }
];

export const plainEfforts = (): { id: string; name: string }[] => PLAIN_EFFORTS;

export const matchEffort = (values: { id: string; name: string }[], plain: string) => values.find((v) => v.id.toLowerCase() === plain.toLowerCase()) ?? values.find((v) => v.name.toLowerCase() === plain.toLowerCase()) ?? values.find((v) => v.id.toLowerCase().includes(plain.toLowerCase()));

export function homeAgentsFromView(view: Pick<HomeView, 'agents' | 'moreAgents'>): AcpAgent[] {
  const installed: AcpAgent[] = view.agents.map((one) => ({ id: one.id as AcpId, label: one.label, installed: true, adapter: false, install: '' }));
  const more: AcpAgent[] = view.moreAgents.map((one) => ({ id: one.id as AcpId, label: one.label, installed: false, adapter: false, install: one.install }));

  return [...installed, ...more];
}

export type AutoPickInput = {
  hasHome: boolean;
  homeQuiet: boolean;
  autoPicked: boolean;
  listed: boolean;
  current: string | null;
  agents: AcpAgent[];
  chats: ChatRow[];
  preferred?: string | null;
};

export function autoPickAgent({ hasHome, homeQuiet, autoPicked, listed, current, agents, chats, preferred }: AutoPickInput): string | null {
  if ((hasHome && !homeQuiet) || autoPicked || !listed) {
    return null;
  }
  const known = agents.some((agent) => agent.id === current);
  if (current !== null && known) {
    return null;
  }
  if (preferred && agents.some((agent) => agent.id === preferred && agent.installed)) {
    return preferred;
  }

  return defaultAgent(agents, chats);
}

export type ModelWakeInput = {
  open: boolean;
  hasModel: boolean;
  agent: string | null;
  state: AiState;
  chat: string | null;
  hasItems: boolean;
  slug?: string;
};

export function modelWakeRequest({ open, hasModel, agent, state, chat, hasItems, slug }: ModelWakeInput): HostMessage | null {
  if (!open || hasModel || !agent || state === AiState.Starting || state === AiState.Busy) {
    return null;
  }
  if (state === AiState.Idle) {
    return hasItems ? { kind: ToHost.AiSwitch, agent: agent as never } : { kind: ToHost.AiStart, agent: agent as never, slug };
  }

  return chat ? { kind: ToHost.AiWake } : null;
}

export type AsksChoice = { id: string; name: string; policy: Policy; modes: string[]; needsMode: boolean; hint?: string };

export const ASKS: AsksChoice[] = [
  { id: 'always', name: 'every time', policy: Policy.Ask, modes: ['default'], needsMode: false },
  { id: 'big', name: 'only for big things', policy: Policy.Edits, modes: ['acceptEdits', 'accept-edits'], needsMode: false },
  { id: 'never', name: 'never', policy: Policy.Auto, modes: ['auto', 'bypassPermissions', 'yolo'], needsMode: false, hint: 'edits, commands, network and sending run without asking. it stops only for secrets, forced deletes and untrusted content' },
  { id: 'plan', name: 'just plan it', policy: Policy.Ask, modes: ['plan'], needsMode: true }
];

export const modeOf = (choice: AsksChoice, available: { id: string }[]): string | null => choice.modes.find((id) => available.some((m) => m.id === id)) ?? null;

export const asksFor = (available: { id: string }[]): AsksChoice[] => ASKS.filter((choice) => !choice.needsMode || modeOf(choice, available) !== null);

export const RISKY_MODES = ['bypassPermissions', 'yolo'];
export const RISKY_HINT = 'it can run any command on this computer';

export const isRisky = (choice: AsksChoice, available: { id: string }[]): boolean => RISKY_MODES.includes(modeOf(choice, available) ?? '');

export function asksNow(mode: string | null, policy: Policy, available: { id: string }[]): AsksChoice | undefined {
  const byMode = ASKS.find((c) => c.modes.some((id) => id === mode) && mode !== 'default');
  if (byMode) {
    return byMode;
  }

  return ASKS.find((c) => !c.needsMode && c.policy === policy);
}
