export const IN_MS = 220;
export const OUT_MS = 260;
export const MIN_VISIBLE_MS = 600;

const SETTLE = 0.018;
const SETTLE_FROM = 0.6;

export type Timeline = { startedAt: number; endedAt: number | null };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

function expoInOut(t: number): number {
  if (t <= 0) {
    return 0;
  }

  if (t >= 1) {
    return 1;
  }

  return t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2;
}

function settled(t: number): number {
  const base = expoInOut(t);
  if (t <= SETTLE_FROM || t >= 1) {
    return base;
  }

  return base + SETTLE * Math.sin(Math.PI * ((t - SETTLE_FROM) / (1 - SETTLE_FROM)));
}

const leaveAt = (line: Timeline) => (line.endedAt === null ? Infinity : Math.max(line.endedAt, line.startedAt + MIN_VISIBLE_MS));

export function intensityAt(line: Timeline, now: number): number {
  const rising = settled(clamp01((now - line.startedAt) / IN_MS));
  const falling = expoInOut(1 - clamp01((now - leaveAt(line)) / OUT_MS));

  return Math.min(rising, falling);
}

export const isOver = (line: Timeline, now: number): boolean => now >= leaveAt(line) + OUT_MS;
