import type { AiCredits } from '../messages';
import type { AcpAgent } from '../host/ai/acp-agents';
import type { AgentCost } from '../host/usage/cost-ledger';
import type { Pause } from '../host/ai/transcript';
import type { QuotaReading } from '../host/usage/quota-book';
import type { QuotaWindow } from '../host/usage/quota';
import { UsageScope, type UsageReport } from '../host/usage/usage-desk';
import { UseGroup } from '../host/usage/credit-use';
import { creditsUsedPercent } from './ai-view';

export enum UsageTone {
  Neutral = 'neutral',
  Ok = 'ok',
  Warn = 'warn',
  Out = 'out'
}

export enum RowNote {
  AfterChat = 'after-chat',
  AfterAnswer = 'after-answer',
  TokensOnly = 'tokens-only',
  TokensAfterAnswer = 'tokens-after-answer',
  NotShared = 'not-shared',
  NoLimits = 'no-limits',
  SignedOut = 'signed-out'
}

export type Meter = { label: string; percent: number; tone: UsageTone; resetsAt?: string };

export type ProviderRow = { id: string; label: string; meters: Meter[]; at?: number; cost?: AgentCost; note?: RowNote };

export type Share = { label: string; percent: number };

export type UsageRing = { percent: number | null; tone: UsageTone; shares: Share[] };

export const EMPTY_REPORT: UsageReport = { scope: UsageScope.Own, costs: {}, agents: {}, tokens: {}, use: null };

export const FEEGA_ID = 'feega';

const FEEGA_LABEL = 'Feega';
const WARN_AT = 80;
const FULL = 100;

const SILENT_UNTIL: Record<string, RowNote> = { claude: RowNote.AfterChat, codex: RowNote.AfterChat, opencode: RowNote.AfterAnswer, gemini: RowNote.TokensAfterAnswer };
const GIVES_NO_LIMITS = [RowNote.NotShared, RowNote.TokensAfterAnswer];

const WINDOW_WORDS: [RegExp, (count: string) => string][] = [
  [/^PT(\d+)H$/, (hours) => `${hours}-hour limit`],
  [/^P7D$/, () => 'weekly limit'],
  [/^P(\d+)D$/, (days) => `${days}-day limit`],
  [/^P\d+M$/, () => 'monthly limit']
];

export const toneOf = (percent: number | null): UsageTone => {
  if (percent === null) {
    return UsageTone.Neutral;
  }
  if (percent >= FULL) {
    return UsageTone.Out;
  }

  return percent >= WARN_AT ? UsageTone.Warn : UsageTone.Ok;
};

const windowWords = (window = ''): string => {
  for (const [shape, words] of WINDOW_WORDS) {
    const found = shape.exec(window);
    if (found) {
      return words(found[1] ?? '');
    }
  }

  return 'limit';
};

const meterOf = ({ window, group, percent, resetsAt }: QuotaWindow): Meter => {
  const shown = Math.min(FULL, Math.max(0, Math.floor(percent)));

  return { label: [group?.toLowerCase(), windowWords(window)].filter(Boolean).join(', '), percent: shown, tone: toneOf(shown), ...(resetsAt && { resetsAt }) };
};

const current = (windows: QuotaWindow[], now: number): QuotaWindow[] => windows.filter(({ resetsAt }) => !resetsAt || Date.parse(resetsAt) > now);

const noteOf = (id: string, reading: QuotaReading | undefined, meters: Meter[], cost: AgentCost | undefined, counted: boolean): RowNote | undefined => {
  if (reading?.signedOut) {
    return RowNote.SignedOut;
  }
  if (meters.length || cost) {
    return undefined;
  }
  if (reading) {
    return RowNote.NoLimits;
  }

  const silent = SILENT_UNTIL[id] ?? RowNote.NotShared;

  return counted && GIVES_NO_LIMITS.includes(silent) ? RowNote.TokensOnly : silent;
};

const rowOf = ({ id, label }: AcpAgent, { agents, costs, tokens }: UsageReport, now: number): ProviderRow => {
  const reading = agents[id];
  const meters = current(reading?.quota?.windows ?? [], now).map(meterOf);
  const cost = costs[id];
  const note = noteOf(id, reading, meters, cost, Boolean(tokens[id]));

  return { id, label, meters, ...(meters.length && { at: reading!.at }), ...(cost && { cost }), ...(note && { note }) };
};

export const providerRows = (agents: AcpAgent[], report: UsageReport, now: number): ProviderRow[] => {
  if (report.scope === UsageScope.Credits) {
    return [];
  }

  return agents.filter(({ id, installed }) => installed && id !== FEEGA_ID).map((agent) => rowOf(agent, report, now));
};

export const ringOf = (credits: AiCredits | null, agents: AcpAgent[], report: UsageReport, now: number): UsageRing => {
  const month = creditsUsedPercent(credits);
  const own = providerRows(agents, report, now).flatMap(({ label, meters }) => (meters.length ? [{ label, percent: Math.max(...meters.map((each) => each.percent)) }] : []));
  const shares = [...(month === null ? [] : [{ label: FEEGA_LABEL, percent: month }]), ...own];
  const percent = shares.length ? Math.max(...shares.map((each) => each.percent)) : null;

  return { percent, tone: toneOf(percent), shares };
};

export const percentText = (percent: number): string => new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 0 }).format(percent / FULL);

export const ringName = ({ shares }: UsageRing): string => (shares.length ? `Usage. ${shares.map(({ label, percent }) => `${label} ${percentText(percent)}`).join(', ')}` : 'Usage');

export const moneyText = (amount: number, currency: string): string => new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);

const localDate = (day: string): Date => {
  const [year, month, date] = day.split('-').map(Number);

  return new Date(year!, month! - 1, date);
};

export const dayText = (day: string): string => localDate(day).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export const periodText = (start: string, by: UseGroup): string => (by === UseGroup.Month ? localDate(start).toLocaleDateString(undefined, { month: 'short' }) : dayText(start));

export const clockText = (at: number): string => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

export const momentText = (ms: number, now: number): string => {
  const at = new Date(ms);
  if (at.toDateString() === new Date(now).toDateString()) {
    return clockText(ms);
  }

  return `${at.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}, ${clockText(ms)}`;
};

export const resetText = (iso: string, now: number): string => `resets ${momentText(Date.parse(iso), now)}`;

export function pauseText({ until, known }: Pause, now: number): string {
  if (until === null) {
    return 'Still at the limit. Feega will not try again by itself.';
  }
  const when = momentText(until, now);

  return known ? `Paused until ${when}. It continues by itself.` : `Paused. No reset time given, next try at ${when}.`;
}
