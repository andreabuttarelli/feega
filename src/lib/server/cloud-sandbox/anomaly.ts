import type { MachineSize } from '$lib/machine-rates';
import { runningCost } from './cost';
import { DAY_WINDOW_MS, HOUR_MS } from './limits';
import { ranInMs } from './time-ran';

export enum Subject {
  User = 'user',
  Org = 'org'
}

export enum Metric {
  Hours = 'hours',
  Opens = 'opens',
  Cost = 'cost'
}

const MICROS_PER_DOLLAR = 1_000_000;

export const THRESHOLDS: Record<Subject, Record<Metric, number>> = {
  [Subject.User]: { [Metric.Hours]: 16, [Metric.Opens]: 20, [Metric.Cost]: 3 * MICROS_PER_DOLLAR },
  [Subject.Org]: { [Metric.Hours]: 32, [Metric.Opens]: 40, [Metric.Cost]: 6 * MICROS_PER_DOLLAR }
};

import type { ProviderKind } from './provider';

export type Use = { provider: ProviderKind; size?: MachineSize; userId: string; orgId: string; startedAtMs: number; stoppedAtMs: number | null; durationMs?: number | null; costMicros: number };

export type Anomaly = { subject: Subject; id: string; metric: Metric; reason: string };

export const keyOf = (subject: Subject, id: string) => `${subject}:${id}`;

type Totals = Record<Metric, number>;

const SUBJECT_ID: Record<Subject, (use: Use) => string> = { [Subject.User]: (use) => use.userId, [Subject.Org]: (use) => use.orgId };

const MEASURE: Record<Metric, (use: Use, fromMs: number, nowMs: number) => number> = {
  [Metric.Hours]: (use, fromMs, nowMs) => ranInMs(use, fromMs, nowMs) / HOUR_MS,
  [Metric.Opens]: () => 1,
  [Metric.Cost]: (use, _fromMs, nowMs) => (use.stoppedAtMs === null ? runningCost(use, nowMs) : use.costMicros)
};

const METRICS = Object.values(Metric);

const totalsOf = (uses: Use[], fromMs: number, nowMs: number): Totals =>
  Object.fromEntries(METRICS.map((metric) => [metric, uses.reduce((sum, use) => sum + MEASURE[metric](use, fromMs, nowMs), 0)])) as Totals;

const activeSince = (uses: Use[], fromMs: number) => uses.filter((use) => (use.stoppedAtMs ?? Infinity) > fromMs);

export function anomaliesOf(uses: Use[], nowMs: number, resolvedAtMs: Record<string, number>): Anomaly[] {
  const found: Anomaly[] = [];

  for (const subject of Object.values(Subject)) {
    const ids = new Set(uses.map(SUBJECT_ID[subject]));

    for (const id of ids) {
      const fromMs = Math.max(nowMs - DAY_WINDOW_MS, resolvedAtMs[keyOf(subject, id)] ?? 0);
      const own = activeSince(uses.filter((use) => SUBJECT_ID[subject](use) === id), fromMs);
      const totals = totalsOf(own, fromMs, nowMs);

      for (const metric of METRICS.filter((one) => totals[one] > THRESHOLDS[subject][one])) {
        found.push({ subject, id, metric, reason: `${subject} ${metric} ${Math.round(totals[metric])} > ${THRESHOLDS[subject][metric]}` });
      }
    }
  }

  return found;
}
