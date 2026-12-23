import { runningCost } from '../cloud-sandbox/cost';
import { DAY_WINDOW_MS, HOUR_MS, MONTH_WINDOW_MS } from '../cloud-sandbox/limits';
import { Standing, standingOf, type GlobalCaps, type GlobalSpend } from './global-cap';

export type MachineSpend = { startedAtMs: number; stoppedAtMs: number | null; costMicros: number };

export type AiSpend = { atMs: number; micros: number };

export type SpendSources = {
  machines: (sinceMs: number) => Promise<MachineSpend[]>;
  ai: (sinceMs: number) => Promise<AiSpend[] | null>;
};

export type SpendReading = { caps: GlobalCaps; spend: GlobalSpend; standing: Standing };

export type SpendGate = { read: () => Promise<SpendReading> };

type Input = { caps: GlobalCaps; sources: SpendSources; nowMs: () => number; cacheMs: number };

const UNREADABLE = Number.POSITIVE_INFINITY;

const machineCost = (session: MachineSpend, nowMs: number) => (session.stoppedAtMs === null ? runningCost(session, nowMs) : session.costMicros);

const within = <T extends { at: number }>(items: T[], windowMs: number, nowMs: number) => items.filter((item) => item.at >= nowMs - windowMs);

const sum = (items: { micros: number }[]) => items.reduce((total, item) => total + item.micros, 0);

async function measure(sources: SpendSources, nowMs: number): Promise<GlobalSpend> {
  const since = nowMs - MONTH_WINDOW_MS;
  const [machines, ai] = await Promise.all([sources.machines(since), sources.ai(since)]);
  const priced = [
    ...machines.map((session) => ({ at: session.startedAtMs, micros: machineCost(session, nowMs) })),
    ...(ai ?? []).map((item) => ({ at: item.atMs, micros: item.micros }))
  ];
  const unreadable = ai === null ? UNREADABLE : 0;

  return {
    hourMicros: sum(within(priced, HOUR_MS, nowMs)) + unreadable,
    dayMicros: sum(within(priced, DAY_WINDOW_MS, nowMs)) + unreadable,
    monthMicros: sum(priced) + unreadable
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

      const spend = await measure(sources, now);
      const reading = { caps, spend, standing: standingOf(caps, spend) };
      cached = { at: now, reading };

      return reading;
    }
  };
}
