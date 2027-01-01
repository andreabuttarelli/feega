import { AgentId, AiState, type AiCredits, type ChatRow } from '../messages';
import type { AcpAgent } from '../host/ai/acp-agents';
import { ACP_LOGOS, AGENT_LOGOS, LOGO_IDS, type AgentLogo } from './agent-logos';
import { POLICY_ROWS, type Policy } from '../host/ai/permission-policy';
import { ConfigCategory, RULES_OFF_MODES, type ConfigView, type ModeView } from '../host/ai/agent-session';
import { ItemKind, type Item } from '../host/ai/transcript';
import { BOARD_CONTEXT_HEAD } from './board-context';

export enum Dot {
  Grey = 'grey',
  Amber = 'amber',
  Green = 'green'
}

export type Status = { label: string; dot: Dot };

export const SUGGESTIONS = ['Make this more spacious', 'Match the button styles', 'Explain this component'];

const STATUS: Record<AiState, Status> = {
  [AiState.Idle]: { label: 'Not connected', dot: Dot.Grey },
  [AiState.Starting]: { label: 'Connecting…', dot: Dot.Amber },
  [AiState.Ready]: { label: 'Ready', dot: Dot.Green },
  [AiState.Busy]: { label: 'Working…', dot: Dot.Amber }
};

export const statusOf = (state: AiState): Status => STATUS[state];

const SELECTED_ITEM = /^- \S+ \(\w+\) "([^"]*)"/gm;

const SELECTION = /^Feega selection(: \d+ elements)?/;

function subjectOf(context: string | null): string | null {
  const selection = context?.match(SELECTION);
  if (selection) {
    return selection[1] ? 'these elements' : 'this element';
  }
  if (!context?.startsWith(BOARD_CONTEXT_HEAD)) {
    return null;
  }
  const names = [...context.matchAll(SELECTED_ITEM)].map((one) => one[1]);

  return names.length === 1 ? names[0] : 'this board';
}

const ROLE_BREAK = /[:,.]/;

export const shortRole = (role: string): string => role.split(ROLE_BREAK)[0].trim();

export const emptyLineOf = (name: string | null, context: string | null): string => `Ask ${name ?? 'an agent'} to change ${subjectOf(context) ?? 'your app'}.`;

const AGENT_PREFERENCE: string[] = ['claude', 'codex', 'opencode', 'gemini', 'antigravity', 'cursor', 'copilot', 'kimi'];

const preferenceRank = (id: string): number => {
  const rank = AGENT_PREFERENCE.indexOf(id);
  return rank === -1 ? AGENT_PREFERENCE.length : rank;
};

export const byPreference = (agents: AcpAgent[]): AcpAgent[] => [...agents].sort((a, b) => preferenceRank(a.id) - preferenceRank(b.id));

export const defaultAgent = (agents: AcpAgent[], chats: ChatRow[]): string | null => {
  const detected = byPreference(agents.filter((a) => a.installed && !a.failing));
  const lastUsed = [...chats].sort((a, b) => b.updatedAt - a.updatedAt).find((chat) => detected.some((a) => a.id === chat.agent));
  return lastUsed?.agent ?? detected[0]?.id ?? null;
};

export const startingAgent = (wanted: string, agents: AcpAgent[]): string => {
  if (agents.some((a) => a.id === wanted && a.installed)) {
    return wanted;
  }

  return byPreference(agents.filter((a) => a.installed))[0]?.id ?? wanted;
};

export enum SendBlock {
  Opening = 'opening',
  Stopped = 'stopped',
  NoAgent = 'no-agent',
  Choose = 'choose',
  Connecting = 'connecting',
  OutOfCredits = 'out-of-credits'
}

export const BLOCK_MESSAGES: Record<SendBlock, string> = {
  [SendBlock.Opening]: 'Your message goes as soon as the project is open.',
  [SendBlock.Stopped]: 'This project is not open yet. Your message stays here until it is.',
  [SendBlock.NoAgent]: 'No coding agent found on this computer. Install one (Claude Code, Codex…) to chat',
  [SendBlock.Choose]: 'Choose an agent to send this message.',
  [SendBlock.Connecting]: 'Connecting to the agent. Your message is kept.',
  [SendBlock.OutOfCredits]: 'Out of Feega credits. A monthly plan lets you send this. Your message is kept.'
};

type SendContext = { agent: string | null; detected: number; state: AiState; credits?: AiCredits | null; place?: Place };

export enum Place {
  Open = 'open',
  Opening = 'opening',
  Stopped = 'stopped'
}

export const WAITS: ReadonlySet<SendBlock> = new Set([SendBlock.Opening, SendBlock.Stopped, SendBlock.Connecting]);

export const sendBlock = ({ agent, detected, state, credits, place }: SendContext): SendBlock | null => {
  if (place === Place.Opening) {
    return SendBlock.Opening;
  }
  if (place === Place.Stopped) {
    return SendBlock.Stopped;
  }
  if (agent === null) {
    return detected > 0 ? SendBlock.Choose : SendBlock.NoAgent;
  }
  if (agent === FEEGA_AGENT && credits && credits.balance <= 0) {
    return SendBlock.OutOfCredits;
  }
  return state === AiState.Ready || state === AiState.Busy || state === AiState.Starting ? null : SendBlock.Connecting;
};

export const FEEGA_AGENT = 'feega';

export const LOW_CREDITS = 100;

export enum CreditsLevel {
  Unknown = 'unknown',
  Plenty = 'plenty',
  Low = 'low',
  Out = 'out'
}

export type CreditsLine = { text: string; buy: boolean; level: CreditsLevel; notice?: string };

const clockOf = (untilMs: number, nowMs: number): string => {
  const day = (ms: number) => new Date(ms).toDateString();
  const hour = new Date(untilMs).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });

  return day(untilMs) === day(nowMs) ? hour : `tomorrow at ${hour}`;
};

const machinesNoticeOf = (credits: AiCredits, nowMs: number): { notice?: string } => {
  const until = credits.machinesStopAt ? Date.parse(credits.machinesStopAt) : Number.NaN;

  return Number.isNaN(until) ? {} : { notice: `Your credits are out. Your Cloud apps stay on until ${clockOf(until, nowMs)}, then sleep once your work is safe. Your own computer and your own agents keep working.` };
};

export function creditsLineOf(credits: AiCredits | null, nowMs: number = Date.now()): CreditsLine {
  if (!credits) {
    return { text: 'Sign in to use Feega credits', buy: false, level: CreditsLevel.Unknown };
  }

  const month = credits.monthly ? `, ${credits.monthly.toLocaleString('en-US')} this month` : '';
  const text = `${credits.balance.toLocaleString('en-US')} credits${month}`;
  if (credits.balance <= 0) {
    return { text, buy: true, level: CreditsLevel.Out, ...machinesNoticeOf(credits, nowMs) };
  }

  return credits.balance <= LOW_CREDITS ? { text, buy: true, level: CreditsLevel.Low } : { text, buy: false, level: CreditsLevel.Plenty };
}

export const needsSignIn = (agent: AcpAgent, credits: AiCredits | null | undefined): boolean => agent.id === FEEGA_AGENT && !agent.installed && credits === null;

export const choosable = (agents: AcpAgent[], credits: AiCredits | null | undefined): AcpAgent[] => agents.filter((agent) => agent.installed || needsSignIn(agent, credits));

export const shownBlock = (block: SendBlock | null, machinesNotice: string | undefined): SendBlock | null => (block === SendBlock.OutOfCredits && machinesNotice ? null : block);

export type CreditsOffer = { label: string; url: string };

export function creditsOfferOf(credits: AiCredits | null): CreditsOffer | null {
  if (!credits) {
    return null;
  }

  return { label: credits.plan ? 'Change plan' : 'See plans', url: credits.planUrl ?? credits.buyUrl };
}

export type AgentMark = { logo: AgentLogo | null; initial: string };

export function markOf(id: string, label: string): AgentMark {
  const logoId = LOGO_IDS[id];
  return { logo: logoId ? AGENT_LOGOS[logoId] : (ACP_LOGOS[id] ?? null), initial: label.charAt(0).toUpperCase() };
}

export const isThinking = (busy: boolean, items: Item[]): boolean => {
  const last = items.at(-1);
  return busy && (last === undefined || last.kind === ItemKind.User || last.kind === ItemKind.Peer || last.kind === ItemKind.Thought || last.kind === ItemKind.Tool);
};

export const isStarting = (state: AiState, items: Item[]): boolean => {
  const last = items.at(-1);
  return state === AiState.Starting && (last?.kind === ItemKind.User || last?.kind === ItemKind.Peer);
};

export const RULES_OFF_NOTICE = 'Rules off: this agent runs in its own auto mode.';

export const rulesOff = (mode: string | null): boolean => mode !== null && RULES_OFF_MODES.has(mode);

export const isDanger = (policy: Policy): boolean => POLICY_ROWS.find((row) => row.id === policy)?.danger ?? false;

const AGO_UNITS: [number, string][] = [
  [7 * 86_400_000, 'w'],
  [86_400_000, 'd'],
  [3_600_000, 'h'],
  [60_000, 'm']
];

export const agoOf = (now: number, then: number): string => {
  const elapsed = now - then;
  const unit = AGO_UNITS.find(([size]) => elapsed >= size);
  return unit ? `${Math.floor(elapsed / unit[0])}${unit[1]}` : 'now';
};

export const pickerOf = (configs: ConfigView[], category: ConfigCategory): ConfigView | undefined => configs.find((c) => c.category === category);

export const ZERO_RETENTION_TITLE = 'Zero data retention: the provider does not store your prompts';

export const creditsOf = (credits: number): string => (credits === 0 ? 'Free' : `~${credits} ${credits === 1 ? 'credit' : 'credits'}`);

export const NEW_TAG = 'New';

export type ValueGroup = { label: string | null; values: ModeView[] };

const byMaker = (values: ModeView[]): ValueGroup[] =>
  values.reduce<ValueGroup[]>((groups, value) => {
    const label = value.group ?? null;
    const last = groups.at(-1);
    last && last.label === label ? last.values.push(value) : groups.push({ label, values: [value] });

    return groups;
  }, []);

const POPULAR = 'Popular';

export const groupsOf = (values: ModeView[]): ValueGroup[] => {
  const popular = values.filter((value) => value.popular !== undefined).sort((a, b) => a.popular! - b.popular!);

  return [...(popular.length ? [{ label: POPULAR, values: popular }] : []), ...byMaker(values.filter((value) => value.popular === undefined))];
};

const GATEWAY_ID = /^[\w-]+\/(.+)$/;
const GATEWAY_VARIANT = / \([^)]*\)$/;
const CLAUDE_ID = /^claude-([a-z]+)-(\d+(?:\.\d+)*)$/;

const plainName = (name: string): string => {
  const bare = GATEWAY_ID.exec(name)?.[1]?.replace(GATEWAY_VARIANT, '');
  const claude = bare ? CLAUDE_ID.exec(bare) : null;

  return claude ? `${claude[1][0].toUpperCase()}${claude[1].slice(1)} ${claude[2]}` : (bare ?? name);
};

export const valueName = (option: ConfigView): string => plainName(option.values.find((v) => v.id === option.current)?.name ?? option.current);

export enum MenuRowId {
  Approvals = 'approvals',
  Mode = 'mode',
  Agent = 'agent'
}

export type MenuRow = { id: MenuRowId; label: string; value: string };

type MenuContext = { modes: ModeView[]; mode: string | null; policy: Policy; agent: string | null };

const MENU_ROWS: { id: MenuRowId; label: string; value: (context: MenuContext) => string | null }[] = [
  { id: MenuRowId.Approvals, label: 'Approvals', value: ({ policy }) => POLICY_ROWS.find((row) => row.id === policy)?.name ?? policy },
  { id: MenuRowId.Mode, label: 'Mode', value: ({ modes, mode }) => (modes.length ? (modes.find((m) => m.id === mode) ?? modes[0]).name : null) },
  { id: MenuRowId.Agent, label: 'Agent', value: ({ agent }) => agent }
];

export const menuRows = (context: MenuContext): MenuRow[] =>
  MENU_ROWS.flatMap(({ id, label, value }) => {
    const shown = value(context);
    return shown === null ? [] : [{ id, label, value: shown }];
  });

export type ChipPart = { text: string; muted: boolean; maker: string | null };

const CHIP_PARTS: { category: ConfigCategory; muted: boolean }[] = [
  { category: ConfigCategory.Model, muted: false },
  { category: ConfigCategory.Effort, muted: true }
];

const titled = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const makerOfCurrent = (option: ConfigView): string | null => (option.values.find((v) => v.id === option.current) ?? option.values[0])?.group ?? null;

export const modelChip = (configs: ConfigView[]): ChipPart[] =>
  CHIP_PARTS.flatMap(({ category, muted }) => {
    const option = pickerOf(configs, category);
    if (!option) {
      return [];
    }

    return category === ConfigCategory.Model ? [{ text: titled(valueName(option)), muted, maker: makerOfCurrent(option) }] : [{ text: valueName(option), muted, maker: null }];
  });

export enum Sheet {
  Root,
  Approvals,
  Mode,
  Agent,
  Models,
  Effort,
  Stills
}

const PERCENT = 100;

export function creditsUsedPercent(credits: AiCredits | null): number | null {
  if (!credits?.enabled || !credits.monthly) {
    return null;
  }
  const spent = Math.round(PERCENT * (1 - credits.balance / credits.monthly));

  return Math.min(PERCENT, Math.max(0, spent));
}
