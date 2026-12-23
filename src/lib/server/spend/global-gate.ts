import type { ProviderKind } from '../cloud-sandbox/provider';
import { runningCost } from '../cloud-sandbox/cost';
import { DAY_WINDOW_MS, HOUR_MS, MONTH_WINDOW_MS } from '../cloud-sandbox/limits';
import { Standing, standingOf, type GlobalCaps, type GlobalSpend } from './global-cap';

export type MachineSpend = { provider: ProviderKind; orgId: string; startedAtMs: number; stoppedAtMs: number | null; costMicros: number };

export type AiSpend = { orgId: string; atMs: number; micros: number };

export type SpendSources = {
  machines: (sinceMs: number) => Promise<MachineSpend[]>;
  ai: (sinceMs: number) => Promise<AiSpend[] | null>;
  paidOrgs: () => Promise<ReadonlySet<string> | null>;
};

export type SpendReading = { caps: GlobalCaps; spend: GlobalSpend; standing: Standing; paidDayMicros: number };

export type SpendGate = { read: () => Promise<SpendReading> };

type Input = { caps: GlobalCaps; sources: SpendSources; nowMs: () => number; cacheMs: number };

const UNREADABLE = Number.POSITIVE_INFINITY;

const machineCost = (session: MachineSpend, nowMs: number) => (session.stoppedAtMs === null ? runningCost(session, nowMs) : session.costMicros);

const within = <T extends { at: number }>(items: T[], windowMs: number, nowMs: number) => items.filter((item) => item.at >= nowMs - windowMs);

const sum = (items: { micros: number }[]) => items.reduce((total, item) => total + item.micros, 0);

type Measured = { given: GlobalSpend; paidDayMicros: number };

async function measure(sources: SpendSources, nowMs: number): Promise<Measured> {
  const since = nowMs - MONTH_WINDOW_MS;
  const [machines, ai, paying] = await Promise.all([sources.machines(since), sources.ai(since), sources.paidOrgs()]);
  const priced = [
    ...machines.map((session) => ({ org: session.orgId, at: session.startedAtMs, micros: machineCost(session, nowMs) })),
    ...(ai ?? []).map((item) => ({ org: item.orgId, at: item.atMs, micros: item.micros }))
  ];
  const paid = priced.filter((item) => paying?.has(item.org));
  const given = priced.filter((item) => !paying?.has(item.org));
  const unreadable = ai === null ? UNREADABLE : 0;

  return {
    given: {
      hourMicros: sum(within(given, HOUR_MS, nowMs)) + unreadable,
      dayMicros: sum(within(given, DAY_WINDOW_MS, nowMs)) + unreadable,
      monthMicros: sum(given) + unreadable
    },
    paidDayMicros: sum(within(paid, DAY_WINDOW_MS, nowMs))
  };
}

export function spendGate({ caps, sources, nowMs, cacheMs }: Input): SpendGate {
  let cached: { at: number; reading: SpendReading } | null = null;

  return {
    read: async () => {
      const now = nowMs();
      if (cached && now - cached.at < cacheMs) {
        return cached.reading;
      }

      const { given: spend, paidDayMicros } = await measure(sources, now);
      const reading = { caps, spend, standing: standingOf(caps, spend), paidDayMicros };
      cached = { at: now, reading };

      return reading;
    }
  };
}
