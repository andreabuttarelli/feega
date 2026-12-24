export type Sample = { t: number; x: number; y: number };

export type Speed = { x: number; y: number };

export const STOP_BELOW = 0.02;

const RECENT_MS = 100;
const KEPT_PER_MS = 0.95 ** (1 / 16);
const STILL: Speed = { x: 0, y: 0 };

export function velocityOf(samples: Sample[]): Speed {
  const last = samples.at(-1);
  if (!last) {
    return STILL;
  }
  const recent = samples.filter((one) => last.t - one.t <= RECENT_MS);
  const first = recent[0];
  const span = last.t - first.t;
  if (span <= 0 || recent.length < 2) {
    return STILL;
  }

  return { x: (last.x - first.x) / span, y: (last.y - first.y) / span };
}

export function flickStep(speed: Speed, dtMs: number): { dx: number; dy: number; v: Speed } {
  const keep = KEPT_PER_MS ** dtMs;
  const v = { x: speed.x * keep, y: speed.y * keep };
  const slow = Math.hypot(v.x, v.y) < STOP_BELOW;

  return { dx: speed.x * dtMs, dy: speed.y * dtMs, v: slow ? STILL : v };
}
