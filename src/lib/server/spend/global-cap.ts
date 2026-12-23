export type GlobalCaps = { dailyMicros: number; monthlyMicros: number };

export type GlobalSpend = { hourMicros: number; dayMicros: number; monthMicros: number };

export enum Standing {
  Open = 'open',
  Full = 'full'
}

type Env = Record<string, string | undefined>;

const MICROS_PER_DOLLAR = 1_000_000;
const PERCENT = 100;
const LEVELS = [50, 80, 100];

const DEFAULT_PAID_ALERT_USD = 50;

const microsOf = (value: string | undefined): number => {
  const dollars = Number(value);

  return Number.isFinite(dollars) && dollars > 0 ? Math.round(dollars * MICROS_PER_DOLLAR) : 0;
};

export const paidAlertMicrosOf = (env: Env): number => microsOf(env.SPEND_PAID_DAILY_ALERT_USD) || DEFAULT_PAID_ALERT_USD * MICROS_PER_DOLLAR;

export const globalCapsOf = (env: Env): GlobalCaps => ({ dailyMicros: microsOf(env.SPEND_DAILY_CAP_USD), monthlyMicros: microsOf(env.SPEND_MONTHLY_CAP_USD) });

const configured = ({ dailyMicros, monthlyMicros }: GlobalCaps): boolean => dailyMicros > 0 && monthlyMicros > 0;

export function standingOf(caps: GlobalCaps, spend: GlobalSpend): Standing {
  if (!configured(caps)) {
    return Standing.Full;
  }

  return spend.dayMicros >= caps.dailyMicros || spend.monthMicros >= caps.monthlyMicros ? Standing.Full : Standing.Open;
}

export function levelsReached(caps: GlobalCaps, spend: GlobalSpend): number[] {
  if (!configured(caps)) {
    return [];
  }

  const used = Math.max(spend.dayMicros / caps.dailyMicros, spend.monthMicros / caps.monthlyMicros) * PERCENT;

  return LEVELS.filter((level) => used >= level);
}
