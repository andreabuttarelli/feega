export type Ran = { startedAtMs: number; stoppedAtMs: number | null; durationMs?: number | null };

const spanInMs = (ran: Ran, fromMs: number, nowMs: number) => Math.max(0, (ran.stoppedAtMs ?? nowMs) - Math.max(ran.startedAtMs, fromMs));

const knownRunMs = (ran: Ran): number | null => (ran.stoppedAtMs === null ? null : (ran.durationMs ?? null));

const hasGaps = (ran: Ran): boolean => ran.stoppedAtMs !== null && (knownRunMs(ran) ?? Infinity) < ran.stoppedAtMs - ran.startedAtMs;

export const ranInMs = (ran: Ran, fromMs: number, nowMs: number): number => Math.min(spanInMs(ran, fromMs, nowMs), knownRunMs(ran) ?? Infinity);

export const leavesWindowAt = (ran: Ran, windowMs: number): number => (ran.stoppedAtMs !== null && hasGaps(ran) ? ran.stoppedAtMs : ran.startedAtMs) + windowMs;
