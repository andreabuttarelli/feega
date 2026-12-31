import type { MachineSize } from '$lib/machine-rates';
import type { Caps } from './config';
import { runningCost, snapshotMicrosPerDay } from './cost';
import type { ProviderKind } from './provider';
import { DAY_WINDOW_MS, MONTH_WINDOW_MS } from './limits';

export enum CapHit {
  Daily = 'daily',
  Monthly = 'monthly'
}

export type SpentSession = { provider: ProviderKind; size?: MachineSize; startedAtMs: number; stoppedAtMs: number | null; costMicros: number };

export type Headroom = { open: true; hit: null } | { open: false; hit: CapHit };

type Input = { caps: Caps; sessions: SpentSession[]; snapshotBytes: number; nowMs: number };

const DAYS_PER_MONTH = 30;

const costOf = (session: SpentSession, nowMs: number) => (session.stoppedAtMs === null ? runningCost(session, nowMs) : session.costMicros);

export function spentIn(sessions: SpentSession[], windowMs: number, nowMs: number): number {
  return sessions.filter((session) => session.startedAtMs >= nowMs - windowMs).reduce((sum, session) => sum + costOf(session, nowMs), 0);
}

export function headroomOf({ caps, sessions, snapshotBytes, nowMs }: Input): Headroom {
  const daySnapshots = snapshotMicrosPerDay(snapshotBytes);

  if (spentIn(sessions, DAY_WINDOW_MS, nowMs) + daySnapshots >= caps.dailyMicros) {
    return { open: false, hit: CapHit.Daily };
  }
  if (spentIn(sessions, MONTH_WINDOW_MS, nowMs) + daySnapshots * DAYS_PER_MONTH >= caps.monthlyMicros) {
    return { open: false, hit: CapHit.Monthly };
  }

  return { open: true, hit: null };
}
