import { levelsReached, type GlobalCaps, type GlobalSpend } from './global-cap';

export enum AlertKind {
  TeamCap = 'alert_team_cap',
  Global50 = 'alert_global_50',
  Global80 = 'alert_global_80',
  Global100 = 'alert_global_100',
  Unusual = 'alert_unusual',
  AiUpstreamOut = 'alert_ai_upstream_out',
  PaidSpend = 'alert_paid_spend'
}

export type OwnerMail = { to: string; subject: string; text: string; html: string };

export type AlertPort = {
  to: string | null;
  alreadySent: (kind: AlertKind, sinceMs: number) => Promise<boolean>;
  record: (kind: AlertKind, text: string) => Promise<void>;
  send: (mail: OwnerMail) => Promise<void>;
};

const DAY_MS = 86_400_000;
const UNUSUAL_HOUR_SHARE = 0.25;

const KIND_OF_LEVEL: Record<number, AlertKind> = { 50: AlertKind.Global50, 80: AlertKind.Global80, 100: AlertKind.Global100 };

const SUBJECT_OF: Record<AlertKind, string> = {
  [AlertKind.TeamCap]: 'A team hit its Cloud cap',
  [AlertKind.Global50]: 'Cloud spend at 50% of the cap',
  [AlertKind.Global80]: 'Cloud spend at 80% of the cap',
  [AlertKind.Global100]: 'Cloud is full: spend at the cap',
  [AlertKind.Unusual]: 'Unusual Cloud spend in the last hour',
  [AlertKind.AiUpstreamOut]: 'The AI gateway refused a request: credits or budget are out',
  [AlertKind.PaidSpend]: 'Customers spent a lot of purchased credits today'
};

export async function alertOwner(port: AlertPort, kind: AlertKind, text: string, nowMs: number): Promise<void> {
  if (!port.to || (await port.alreadySent(kind, nowMs - DAY_MS))) {
    return;
  }

  await port.record(kind, text);
  await port.send({ to: port.to, subject: SUBJECT_OF[kind], text, html: `<p>${text}</p>` });
}

const dollars = (micros: number): string => (micros / 1_000_000).toFixed(2);

export type PaidSpend = { dayMicros: number; alertMicros: number };

export async function spendAlerts(port: AlertPort, { caps, spend, paid }: { caps: GlobalCaps; spend: GlobalSpend; paid?: PaidSpend }, nowMs: number): Promise<void> {
  const text = `Spend now: hour ${dollars(spend.hourMicros)}, day ${dollars(spend.dayMicros)}, month ${dollars(spend.monthMicros)} dollars. Caps: day ${dollars(caps.dailyMicros)}, month ${dollars(caps.monthlyMicros)}.`;

  for (const level of levelsReached(caps, spend)) {
    await alertOwner(port, KIND_OF_LEVEL[level], text, nowMs);
  }

  if (caps.dailyMicros > 0 && spend.hourMicros >= caps.dailyMicros * UNUSUAL_HOUR_SHARE) {
    await alertOwner(port, AlertKind.Unusual, text, nowMs);
  }

  if (paid && paid.dayMicros >= paid.alertMicros) {
    await alertOwner(port, AlertKind.PaidSpend, `Spend covered by purchased credits in the last day: ${dollars(paid.dayMicros)} dollars. Nothing was stopped.`, nowMs);
  }
}
