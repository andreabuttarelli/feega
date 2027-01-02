import type { QuotaWindow } from '../usage/quota';
import { ItemKind, type Item, type Pause } from './transcript';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const FULL = 100;
const NOON = 12;
const RESET_MARGIN_MS = MINUTE;

const WAITS = [5 * MINUTE, 15 * MINUTE, 30 * MINUTE, HOUR, 2 * HOUR];

export const MAX_LIMIT_TRIES = WAITS.length;

export const LIMIT_NOTE = 'Your previous attempt stopped at the usage limit, which has now reset. What you already did is still there. Check it and carry on from where you stopped. Do not do finished steps again.';

const EPOCH = /\|\s*(\d{10})\b/;
const AT = /resets?\s+(?:at\s+|on\s+)?(?:([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,|\s+at)?\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i;
const IN = /\bin\s+((?:\d+(?:\.\d+)?\s*(?:days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b[\s,]*(?:and\s+)?)+)/i;
const PART = /(\d+(?:\.\d+)?)\s*([dhms])/gi;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const UNIT_MS: Record<string, number> = { d: DAY, h: HOUR, m: MINUTE, s: SECOND };

function clockReset(reason: string, now: number): number | null {
  const found = reason.match(AT);
  if (!found) {
    return null;
  }
  const [, month, day, hour, minute, half] = found;
  const at = new Date(now);
  at.setHours((Number(hour) % NOON) + (half!.toLowerCase() === 'pm' ? NOON : 0), Number(minute ?? 0), 0, 0);
  if (month === undefined) {
    at.getTime() <= now && at.setDate(at.getDate() + 1);
    return at.getTime();
  }
  const index = MONTHS.indexOf(month.toLowerCase());
  if (index === -1) {
    return null;
  }
  at.setMonth(index, Number(day));
  at.getTime() <= now && at.setFullYear(at.getFullYear() + 1);

  return at.getTime();
}

function spanReset(reason: string, now: number): number | null {
  const span = reason.match(IN)?.[1];

  return span ? now + [...span.matchAll(PART)].reduce((total, [, count, unit]) => total + Number(count) * UNIT_MS[unit!.toLowerCase()]!, 0) : null;
}

function epochReset(reason: string): number | null {
  const found = reason.match(EPOCH)?.[1];

  return found ? Number(found) * SECOND : null;
}

function windowReset(windows: QuotaWindow[], now: number): number | null {
  const full = windows.filter(({ percent, resetsAt }) => percent >= FULL && resetsAt && Date.parse(resetsAt) > now);
  const main = full.filter(({ group }) => !group);
  const resets = (main.length ? main : full).map(({ resetsAt }) => Date.parse(resetsAt!));

  return resets.length ? Math.max(...resets) : null;
}

export function resetOf(reason: string, windows: QuotaWindow[], now: number): number | null {
  const said = epochReset(reason) ?? clockReset(reason, now) ?? spanReset(reason, now);

  return said !== null && said > now ? said : windowReset(windows, now);
}

export function pauseAfter(tries: number, reset: number | null, now: number): Pause {
  if (reset !== null) {
    return { until: reset + RESET_MARGIN_MS, known: true, tries };
  }
  const wait = WAITS[tries];

  return { until: wait === undefined ? null : now + wait, known: false, tries };
}

export function pauseOf(items: Item[]): Pause | null {
  const last = items.at(-1);

  return last?.kind === ItemKind.Error ? (last.pause ?? null) : null;
}

export function withPause(items: Item[], pause: Pause | null): Item[] {
  const last = items.at(-1);
  if (last?.kind !== ItemKind.Error) {
    return items;
  }
  const { pause: _was, ...error } = last;

  return [...items.slice(0, -1), pause ? { ...error, pause } : error];
}
