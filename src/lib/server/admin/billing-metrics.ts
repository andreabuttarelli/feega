import { eachDay, type StatsRange } from './stats-range';

export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'canceled' | 'other';
export type EndReason = 'requested' | 'payment_failed' | 'other';

export type SubscriptionRaw = {
  id: string;
  plan: string;
  monthlyCents: number;
  status: SubscriptionStatus;
  createdAt: number;
  trialEnd: number | null;
  endedAt: number | null;
  endReason: EndReason | null;
};

export type BillingRaw = {
  currency: string;
  subscriptions: SubscriptionRaw[];
  paidInvoices: { paidAt: number; amountCents: number }[];
  failedPayments: { at: number; amountCents: number }[];
  refunds: { at: number; amountCents: number }[];
};

export type BillingSource = { snapshot: () => Promise<BillingRaw> };

const SECONDS_PER_DAY = 86_400;
const PERCENT = 100;
const DAY_LENGTH = 10;

const unixOf = (day: string) => Date.parse(`${day}T00:00:00Z`) / 1000;
const dayOf = (unix: number) => new Date(unix * 1000).toISOString().slice(0, DAY_LENGTH);
const percent = (count: number, total: number) => (total === 0 ? 0 : Math.round((count / total) * PERCENT));

const startsPaying = (sub: SubscriptionRaw) => sub.trialEnd ?? sub.createdAt;

function livesAt(sub: SubscriptionRaw, moment: number) {
  return startsPaying(sub) <= moment && (sub.endedAt === null || sub.endedAt > moment);
}

const endOfDay = (day: string) => unixOf(day) + SECONDS_PER_DAY - 1;

function byPlan(live: SubscriptionRaw[]) {
  const plans = new Map<string, { plan: string; subscriptions: number; mrrCents: number }>();

  for (const sub of live) {
    const own = plans.get(sub.plan) ?? { plan: sub.plan, subscriptions: 0, mrrCents: 0 };
    own.subscriptions++;
    own.mrrCents += sub.monthlyCents;
    plans.set(sub.plan, own);
  }

  return [...plans.values()].sort((a, b) => b.mrrCents - a.mrrCents || a.plan.localeCompare(b.plan));
}

function movement(subs: SubscriptionRaw[], days: string[]) {
  return days.map((day) => {
    const same = (unix: number | null) => unix !== null && dayOf(unix) === day;
    const ended = subs.filter((sub) => same(sub.endedAt));

    return {
      day,
      created: subs.filter((sub) => same(sub.createdAt)).length,
      cancelled: ended.filter((sub) => sub.endReason !== 'payment_failed').length,
      churned: ended.filter((sub) => sub.endReason === 'payment_failed').length
    };
  });
}

function revenue(invoices: BillingRaw['paidInvoices'], range: StatsRange, days: string[]) {
  const perDay = new Map<string, number>();
  let total = 0;

  for (const { paidAt, amountCents } of invoices) {
    const day = dayOf(paidAt);
    if (day < range.from) {
      total += amountCents;
    } else {
      perDay.set(day, (perDay.get(day) ?? 0) + amountCents);
    }
  }

  return days.map((day) => {
    const cents = perDay.get(day) ?? 0;
    total += cents;
    return { day, cents, totalCents: total };
  });
}

function trials(subs: SubscriptionRaw[], now: number) {
  const all = subs.filter((sub) => sub.trialEnd !== null);
  const ended = all.filter((sub) => (sub.trialEnd as number) <= now);
  const converted = ended.filter((sub) => sub.endedAt === null || sub.endedAt > (sub.trialEnd as number));

  return { started: all.length, ended: ended.length, converted: converted.length, conversionPercent: percent(converted.length, ended.length) };
}

function within<T extends { at: number; amountCents: number }>(rows: T[], range: StatsRange) {
  const own = rows.filter((row) => dayOf(row.at) >= range.from && dayOf(row.at) <= range.to);
  return { count: own.length, cents: own.reduce((sum, row) => sum + row.amountCents, 0) };
}

export function billingMetrics(raw: BillingRaw, range: StatsRange, now: Date) {
  const days = eachDay(range.from, range.to);
  const nowUnix = now.getTime() / 1000;
  const live = raw.subscriptions.filter((sub) => livesAt(sub, nowUnix));
  const mrrCents = live.reduce((sum, sub) => sum + sub.monthlyCents, 0);
  const series = revenue(raw.paidInvoices, range, days);

  return {
    currency: raw.currency,
    mrrCents,
    activeSubscriptions: live.length,
    arpuCents: live.length === 0 ? 0 : Math.round(mrrCents / live.length),
    byPlan: byPlan(live),
    mrrTrend: days.map((day) => ({ day, mrrCents: raw.subscriptions.filter((sub) => livesAt(sub, endOfDay(day))).reduce((sum, sub) => sum + sub.monthlyCents, 0) })),
    movement: movement(raw.subscriptions, days),
    revenue: series,
    revenueInRangeCents: series.reduce((sum, point) => sum + point.cents, 0),
    trials: trials(raw.subscriptions, nowUnix),
    failed: within(raw.failedPayments, range),
    refunded: within(raw.refunds, range)
  };
}
