export enum Limit {
  Day = 'day',
  Machines = 'machines',
  Credits = 'credits',
  Money = 'money'
}

export enum Surface {
  Web = 'web',
  App = 'app'
}

export enum Tail {
  OpenOnComputer = 'open_on_computer',
  Back = 'back'
}

export type Machine = { projectId: string; name: string };

export type LimitPayload = {
  limit: Limit;
  usedMs: number | null;
  allowedMs: number | null;
  machines: { allowed: number; running: Machine[] } | null;
  freesAtMs: number | null;
  top: { name: string; ms: number }[];
  offer: { hoursPerDay: number; machines: number } | null;
  viewer: { canBuy: boolean; askNames: string[] };
};

export type Screen = {
  limit: Limit;
  title: string;
  lead: string;
  bar: { fraction: number; label: string } | null;
  top: string | null;
  frees: string | null;
  running: Machine[];
  offer: { label: string; gives: string } | null;
  ask: string | null;
  support: string | null;
  tail: Tail[];
};

type Input = { payload: LimitPayload; surface: Surface; nowMs: number; zone?: string };

const MINUTE_MS = 60_000;
const MINUTES_PER_HOUR = 60;
const TOP_SHOWN = 3;
const SUPPORT = 'Need more? Write to support@feega.app';
const SEE_PLANS = 'See plans';
const CLOCK_LOCALE = 'en-GB';
const DAY_LOCALE = 'en-CA';

const TITLE: Record<Limit, string> = {
  [Limit.Day]: "You used today's hours",
  [Limit.Machines]: 'Too many machines on',
  [Limit.Credits]: 'Your credits are used up',
  [Limit.Money]: 'Your team reached its limit'
};

export function durationOf(ms: number): string {
  const minutes = Math.round(ms / MINUTE_MS);
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const rest = minutes % MINUTES_PER_HOUR;

  if (hours === 0) {
    return `${rest} min`;
  }

  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

const clockOf = (ms: number, zone?: string): string => new Intl.DateTimeFormat(CLOCK_LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: zone }).format(ms);

const dayOf = (ms: number, zone?: string): string => new Intl.DateTimeFormat(DAY_LOCALE, { timeZone: zone }).format(ms);

function freesLine(freesAtMs: number | null, nowMs: number, zone?: string): string | null {
  if (freesAtMs === null) {
    return null;
  }

  const tomorrow = dayOf(freesAtMs, zone) === dayOf(nowMs, zone) ? '' : 'tomorrow ';

  return `Opens again ${tomorrow}at ${clockOf(freesAtMs, zone)}`;
}

function topLine(top: LimitPayload['top']): string | null {
  const used = [...top].filter((one) => one.ms > 0).sort((a, b) => b.ms - a.ms).slice(0, TOP_SHOWN);

  return used.length ? `Most used: ${used.map((one) => `${one.name} ${durationOf(one.ms)}`).join(', ')}` : null;
}

function barOf({ usedMs, allowedMs }: LimitPayload): Screen['bar'] {
  if (usedMs === null || allowedMs === null) {
    return null;
  }

  return { fraction: Math.min(1, usedMs / allowedMs), label: `${durationOf(usedMs)} of ${durationOf(allowedMs)} today` };
}

function leadOf({ limit, allowedMs, machines }: LimitPayload): string {
  if (limit === Limit.Day && allowedMs !== null) {
    return `Your machines can run ${durationOf(allowedMs)} in a day. You used it all.`;
  }
  if (limit === Limit.Machines && machines) {
    return `You can have ${machines.allowed} ${machines.allowed === 1 ? 'machine' : 'machines'} on at once. Stop one to open this project.`;
  }
  if (limit === Limit.Credits) {
    return 'Add credits to keep your projects running.';
  }

  return "Your team's use reached its limit for now.";
}

const WEB_LABEL: Record<Limit, (offer: NonNullable<LimitPayload['offer']>) => string> = {
  [Limit.Day]: (offer) => `Raise to ${offer.hoursPerDay} hours a day`,
  [Limit.Machines]: (offer) => `Raise to ${offer.machines} machines at once`,
  [Limit.Credits]: () => 'Add credits',
  [Limit.Money]: () => SEE_PLANS
};

const labelOf = (limit: Limit, offer: NonNullable<LimitPayload['offer']>, surface: Surface): string => (surface === Surface.App ? SEE_PLANS : WEB_LABEL[limit](offer));

const namesOf = (names: string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

function askLine(askNames: string[]): string {
  return askNames.length ? `Only ${namesOf(askNames)} can change the plan. Ask them.` : 'Ask the owner of your team to change the plan.';
}

const TAIL: Record<Surface, Tail[]> = {
  [Surface.Web]: [Tail.OpenOnComputer, Tail.Back],
  [Surface.App]: [Tail.Back]
};

export function screenOf({ payload, surface, nowMs, zone }: Input): Screen {
  const { limit, offer, viewer } = payload;
  const selling = offer !== null && viewer.canBuy;

  return {
    limit,
    title: TITLE[limit],
    lead: leadOf(payload),
    bar: barOf(payload),
    top: topLine(payload.top),
    frees: freesLine(payload.freesAtMs, nowMs, zone),
    running: payload.machines?.running ?? [],
    offer: selling ? { label: labelOf(limit, offer, surface), gives: `${offer.hoursPerDay} hours a day and ${offer.machines} machines at once` } : null,
    ask: offer !== null && !viewer.canBuy ? askLine(viewer.askNames) : null,
    support: offer === null ? SUPPORT : null,
    tail: TAIL[surface]
  };
}
