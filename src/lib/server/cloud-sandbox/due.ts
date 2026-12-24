import { IDLE_WINDOW_MS, MAX_SESSION_MS, REAP_GRACE_MS } from './limits';
import type { SandboxRow } from './ledger-db';
import { SandboxState } from './states';

export enum Due {
  Expired = 'expired',
  Overdue = 'overdue',
  Idle = 'idle'
}

const SERVING: ReadonlySet<SandboxState> = new Set([SandboxState.Running, SandboxState.Warning]);

export const startOf = (row: SandboxRow) => row.startedAtMs ?? row.createdAtMs;

export const lastLifeOf = (row: SandboxRow) => Math.max(row.lastActivityAtMs ?? 0, startOf(row));

export const DUE: Record<Due, (row: SandboxRow, nowMs: number) => boolean> = {
  [Due.Expired]: (row, nowMs) => SERVING.has(row.state) && nowMs - startOf(row) > MAX_SESSION_MS,
  [Due.Overdue]: (row, nowMs) => SERVING.has(row.state) && nowMs > (row.deadlineAtMs ?? 0) + REAP_GRACE_MS,
  [Due.Idle]: (row, nowMs) => SERVING.has(row.state) && nowMs - lastLifeOf(row) > IDLE_WINDOW_MS + REAP_GRACE_MS
};
