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

export type Machine = { projectId: string; name: string };

export type Offer = { hoursPerDay: number; machines: number; priceEur: number; credits: number; creditHours: number; storeProduct: string | null };

export type LimitPayload = {
  limit: Limit;
  usedMs: number | null;
  allowedMs: number | null;
  machines: { allowed: number; running: Machine[] } | null;
  freesAtMs: number | null;
  top: { name: string; ms: number }[];
  offer: Offer | null;
  viewer: { canBuy: boolean; askNames: string[] };
};

export type Row = { name: string; time: string; fraction: number };

export type Screen = {
  limit: Limit;
  title: string;
  lead: string;
  bar: { fraction: number; label: string } | null;
  rowsTitle: string | null;
  rows: Row[];
  more: string | null;
  frees: string | null;
  running: Machine[];
  offer: { label: string; price: string | null; gives: string; storeProduct: string | null } | null;
  ask: string | null;
  support: string | null;
  computer: { label: string; note: string } | null;
};

type Input = { payload: LimitPayload; surface: Surface; nowMs: number; zone?: string };

const MINUTE_MS = 60_000;
const MINUTES_PER_HOUR = 60;
const TOP_SHOWN = 3;
const NO_BREAK = '\u00a0';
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

const ROWS_TITLE: Record<Limit, string | null> = {
  [Limit.Day]: 'Most used today',
  [Limit.Machines]: null,
  [Limit.Credits]: 'What used them',
  [Limit.Money]: 'Most used today'
};

function rowsOf(top: LimitPayload['top']): { rows: Row[]; more: string | null } {
  const used = [...top].filter((one) => one.ms > 0).sort((a, b) => b.ms - a.ms);
  const biggest = used[0]?.ms ?? 1;
  const rows = used.slice(0, TOP_SHOWN).map((one) => ({ name: one.name, time: durationOf(one.ms), fraction: one.ms / biggest }));
  const left = used.length - rows.length;

  return { rows, more: left > 0 ? `and ${left} more` : null };
}

function barOf({ usedMs, allowedMs }: LimitPayload): Screen['bar'] {
  if (usedMs === null || allowedMs === null) {
    return null;
  }

  return { fraction: Math.min(1, usedMs / allowedMs), label: `${durationOf(usedMs)} of ${durationOf(allowedMs)} today` };
}

function leadOf({ limit, allowedMs, machines }: LimitPayload): string {
  if (limit === Limit.Day && allowedMs !== null) {
    return `Your machines can run ${durationOf(allowedMs)} in a day. You used it all.`.replace(/(\d) (h|min)/g, `$1${NO_BREAK}$2`);
  }
  if (limit === Limit.Machines && machines) {
    return `You can have ${machines.allowed} ${machines.allowed === 1 ? 'machine' : 'machines'} on at once. Stop one to open this project.`;
  }
  if (limit === Limit.Credits) {
    return 'Add credits to keep your projects running.';
  }

  return "Your team's use reached its limit for now.";
}

const LABEL: Record<Limit, (offer: Offer) => string> = {
  [Limit.Day]: (offer) => `Raise to ${offer.hoursPerDay} hours a day`,
  [Limit.Machines]: (offer) => `Raise to ${offer.machines} machines at once`,
  [Limit.Credits]: () => 'Add credits',
  [Limit.Money]: () => SEE_PLANS
};

const GIVES: Record<Limit, (offer: Offer) => string> = {
  [Limit.Day]: (offer) => `${offer.machines} machines at once`,
  [Limit.Machines]: (offer) => `${offer.hoursPerDay} hours a day`,
  [Limit.Credits]: (offer) => `${offer.credits} credits, about ${offer.creditHours} hours`,
  [Limit.Money]: () => ''
};

const offerOf = (limit: Limit, offer: Offer, surface: Surface): NonNullable<Screen['offer']> => ({
  label: LABEL[limit](offer),
  price: surface === Surface.Web ? `${offer.priceEur} € a month, VAT excluded` : null,
  gives: GIVES[limit](offer),
  storeProduct: offer.storeProduct
});

const namesOf = (names: string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

function askLine(askNames: string[]): string {
  return askNames.length ? `Only ${namesOf(askNames)} can change the plan. Ask them.` : 'Ask the owner of your team to change the plan.';
}

const COMPUTER = { label: 'Work on your computer', note: 'No daily hours there. Run npx feega or use the desktop app.' };

export function screenOf({ payload, surface, nowMs, zone }: Input): Screen {
  const { limit, offer, viewer } = payload;
  const selling = offer !== null && viewer.canBuy;

  return {
    limit,
    title: TITLE[limit],
    lead: leadOf(payload),
    bar: barOf(payload),
    rowsTitle: rowsOf(payload.top).rows.length ? ROWS_TITLE[limit] : null,
    ...rowsOf(payload.top),
    frees: freesLine(payload.freesAtMs, nowMs, zone),
    running: payload.machines?.running ?? [],
    offer: selling ? offerOf(limit, offer, surface) : null,
    ask: offer !== null && !viewer.canBuy ? askLine(viewer.askNames) : null,
    support: offer === null ? SUPPORT : null,
    computer: surface === Surface.Web ? COMPUTER : null
  };
}

export function balanceOf(text: string, maxChars: number): string {
  const words = text.split(' ');
  const lines = Math.ceil(text.length / maxChars);
  const target = Math.ceil(text.length / lines);
  const out: string[] = [];
  let line = '';

  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && next.length > target && out.length < lines - 1) {
      out.push(line);
      line = word;
      continue;
    }

    line = next;
  }

  out.push(line);

  return out.join('\n');
}

export const FULL_REACH = 1.05;
