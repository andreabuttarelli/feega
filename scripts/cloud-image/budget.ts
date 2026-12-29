import { hourMicros, WORST_CASE_CPU_SHARE } from '../../src/lib/server/cloud-sandbox/cost';
import { ProviderKind } from '../../src/lib/server/cloud-sandbox/provider';

const MINUTE_MS = 60_000;
const MINUTES_PER_HOUR = 60;
const MICROS_PER_USD = 1_000_000;

export const billedMinutes = (ms: number): number => Math.max(1, Math.ceil(ms / MINUTE_MS));

export const usdOf = (minutes: number): number => Math.round((minutes * hourMicros(ProviderKind.Agent37, WORST_CASE_CPU_SHARE)) / MINUTES_PER_HOUR) / MICROS_PER_USD;

type Awake = { name: string; fromMs: number; toMs: number | null };

export type Meter = ReturnType<typeof meterOf>;

export function meterOf(nowMs: () => number) {
  const machines: Awake[] = [];

  const minutesAt = (atMs: number): number => machines.reduce((sum, one) => sum + billedMinutes((one.toMs ?? atMs) - one.fromMs), 0);

  return {
    start: (name: string) => {
      machines.push({ name, fromMs: nowMs(), toMs: null });
    },
    stop: (name: string) => {
      const one = machines.find((machine) => machine.name === name);
      if (one) {
        one.toMs = nowMs();
      }
    },
    minutes: () => minutesAt(nowMs()),
    spentUsd: () => usdOf(minutesAt(nowMs())),
    worstUsd: (deadlineMs: number) => usdOf(minutesAt(nowMs()) + billedMinutes(deadlineMs - nowMs()))
  };
}
