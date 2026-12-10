import { EXTEND_SLACK_MS, IDLE_WINDOW_MS, MAX_SESSION_MS, WARNING_LEAD_MS } from './limits';
import { SandboxState } from './states';

export enum LeaseMove {
  Extend = 'extend',
  Skip = 'skip',
  Refuse = 'refuse'
}

export type LeaseRow = { state: SandboxState; deadlineMs: number | null; startedAtMs: number | null };

export type Lease = { move: LeaseMove.Extend; deadlineMs: number; byMs: number } | { move: LeaseMove.Skip } | { move: LeaseMove.Refuse };

const REFUSED: Lease = { move: LeaseMove.Refuse };

export function leaseOf(row: LeaseRow, nowMs: number): Lease {
  if (row.state !== SandboxState.Running || row.deadlineMs === null || row.startedAtMs === null) {
    return REFUSED;
  }

  const sessionEndMs = row.startedAtMs + MAX_SESSION_MS;
  const deadlineMs = Math.min(nowMs + IDLE_WINDOW_MS, sessionEndMs);
  if (deadlineMs <= row.deadlineMs && row.deadlineMs >= sessionEndMs) {
    return REFUSED;
  }
  if (deadlineMs - row.deadlineMs < EXTEND_SLACK_MS && deadlineMs < sessionEndMs) {
    return { move: LeaseMove.Skip };
  }

  return { move: LeaseMove.Extend, deadlineMs, byMs: deadlineMs - row.deadlineMs };
}

export function warningIn(deadlineMs: number | null, nowMs: number): number | null {
  if (deadlineMs === null) {
    return null;
  }

  const left = Math.max(0, deadlineMs - nowMs);

  return left <= WARNING_LEAD_MS ? left : null;
}
