import { SignalKind } from '../signals/signal';

export const DAILY_BUDGET = 3;

export const TOKEN_CAP = 200_000;

const HOUR_MS = 3600_000;

export enum Verdict {
  Run = 'run',
  Hold = 'hold',
  Drop = 'drop'
}

export enum Hold {
  Off = 'off',
  Paused = 'paused',
  OverBudget = 'over-budget',
  Capped = 'capped'
}

export type Usage = { day: string; runs: number };

export type WakeSettings = {
  enabled: boolean;
  skipped: SignalKind[];
  dailyBudget: number;
  tokenCap: number;
  pausedUntil: number | null;
  usage: Usage;
  held: Hold | null;
  autoOpen: boolean;
  data: boolean;
};

export type Change = { pause?: '1h' | 'tomorrow' | 'resume'; budget?: number; tokens?: number; autoOpen?: boolean; data?: boolean; enabled?: boolean; skip?: SignalKind; unskip?: SignalKind };

export const DEFAULTS: WakeSettings = { enabled: true, skipped: [], dailyBudget: DAILY_BUDGET, tokenCap: TOKEN_CAP, pausedUntil: null, usage: { day: '', runs: 0 }, held: null, autoOpen: false, data: false };

const KINDS = new Set<string>(Object.values(SignalKind));

const dayOf = (now: number): string => new Date(now).toISOString().slice(0, 10);

export const runsToday = (settings: WakeSettings, now: number): number => (settings.usage.day === dayOf(now) ? settings.usage.runs : 0);

export const spend = (settings: WakeSettings, now: number): WakeSettings => ({ ...settings, usage: { day: dayOf(now), runs: runsToday(settings, now) + 1 } });

export const awake = (settings: WakeSettings, now: number): boolean => settings.enabled && !(settings.pausedUntil !== null && settings.pausedUntil > now);

const holdOf = (settings: WakeSettings, now: number): Hold | null => {
  if (!settings.enabled) {
    return Hold.Off;
  }
  if (settings.pausedUntil !== null && settings.pausedUntil > now) {
    return Hold.Paused;
  }

  return runsToday(settings, now) >= settings.dailyBudget ? Hold.OverBudget : null;
};

export function admit(settings: WakeSettings, kind: SignalKind, now: number): { verdict: Verdict; hold: Hold | null } {
  if (settings.skipped.includes(kind)) {
    return { verdict: Verdict.Drop, hold: null };
  }
  const hold = holdOf(settings, now);

  return { verdict: hold ? Verdict.Hold : Verdict.Run, hold };
}

const tomorrow = (now: number): number => {
  const date = new Date(now);

  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
};

const PAUSES: Record<NonNullable<Change['pause']>, (now: number) => number | null> = {
  '1h': (now) => now + HOUR_MS,
  tomorrow,
  resume: () => null
};

export function change(settings: WakeSettings, edit: Change, now: number): WakeSettings {
  const next = { ...settings };

  if (edit.pause) {
    next.pausedUntil = PAUSES[edit.pause](now);
  }
  if (edit.budget !== undefined && Number.isInteger(edit.budget) && edit.budget >= 0) {
    next.dailyBudget = edit.budget;
  }
  if (edit.tokens !== undefined && Number.isInteger(edit.tokens) && edit.tokens > 0) {
    next.tokenCap = edit.tokens;
  }
  if (edit.autoOpen !== undefined) {
    next.autoOpen = edit.autoOpen;
  }
  if (edit.data !== undefined) {
    next.data = edit.data;
  }
  if (edit.enabled !== undefined) {
    next.enabled = edit.enabled;
  }
  if (edit.skip && !next.skipped.includes(edit.skip)) {
    next.skipped = [...next.skipped, edit.skip];
  }
  if (edit.unskip) {
    next.skipped = next.skipped.filter((kind) => kind !== edit.unskip);
  }

  return next;
}

export function parseSettings(text: string): WakeSettings {
  try {
    const raw = JSON.parse(text) as Partial<WakeSettings>;

    return {
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULTS.enabled,
      skipped: Array.isArray(raw.skipped) ? raw.skipped.filter((kind) => KINDS.has(kind)) : [],
      dailyBudget: Number.isInteger(raw.dailyBudget) && raw.dailyBudget! >= 0 ? raw.dailyBudget! : DEFAULTS.dailyBudget,
      tokenCap: Number.isInteger(raw.tokenCap) && raw.tokenCap! > 0 ? raw.tokenCap! : DEFAULTS.tokenCap,
      pausedUntil: typeof raw.pausedUntil === 'number' ? raw.pausedUntil : null,
      usage: raw.usage && typeof raw.usage.day === 'string' && Number.isInteger(raw.usage.runs) ? raw.usage : DEFAULTS.usage,
      autoOpen: raw.autoOpen === true,
      data: raw.data === true,
      held: Object.values(Hold).includes(raw.held as Hold) ? (raw.held as Hold) : null
    };
  } catch {
    return DEFAULTS;
  }
}

const HELD_TEXT: Record<Hold, string> = {
  [Hold.Off]: 'Wakeups are off, so waiting requests were not run.',
  [Hold.Paused]: 'Wakeups are paused, so waiting requests were not run.',
  [Hold.OverBudget]: 'The daily budget is spent, so waiting requests were not run.',
  [Hold.Capped]: 'A daily cap in .feega/governance.json is reached, so waiting requests were not run.'
};

export function statusOf(settings: WakeSettings, now: number): string {
  const lines = [
    `wakeups: ${settings.enabled ? 'on' : 'off'}`,
    `daily budget: ${runsToday(settings, now)} of ${settings.dailyBudget} runs used`,
    `token cap per run: ${settings.tokenCap}`,
    settings.pausedUntil !== null && settings.pausedUntil > now ? `paused until ${new Date(settings.pausedUntil).toISOString()}` : null,
    settings.data ? 'data agent: on' : null,
    settings.autoOpen ? 'open Feega automatically when a proposal is ready' : null,
    settings.skipped.length ? `skipped signals: ${settings.skipped.join(', ')}` : null,
    settings.held ? HELD_TEXT[settings.held] : null
  ];

  return lines.filter((line): line is string => line !== null).join('\n');
}
