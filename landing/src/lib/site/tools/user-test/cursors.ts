const STOPS = 4;
const SEGMENT_MS = 3200;
const MOVE_SHARE = 0.55;
const CLICK_SHARE = 0.4;
const EXPO_BASE = 2;
const EXPO_POWER = 10;

export const LOOP_MS = STOPS * SEGMENT_MS;

export type Stop = { readonly x: number; readonly y: number; readonly bubble?: string };

export type AiCursor = { readonly name: string; readonly color: string; readonly ink: string; readonly offsetMs: number; readonly route: readonly Stop[] };

export type Frame = { readonly x: number; readonly y: number; readonly click: number | null; readonly bubble: string | null };

export const CURSORS: readonly AiCursor[] = [
  { name: 'Ada', color: '#ff5100', ink: '#000', offsetMs: 0, route: [{ x: 0.12, y: 0.3 }, { x: 0.38, y: 0.62, bubble: 'stuck?' }, { x: 0.52, y: 0.2 }, { x: 0.3, y: 0.78, bubble: '✓' }] },
  { name: 'Bo', color: '#2f6bff', ink: '#fff', offsetMs: 2100, route: [{ x: 0.82, y: 0.7 }, { x: 0.64, y: 0.3, bubble: '✓' }, { x: 0.9, y: 0.22 }, { x: 0.7, y: 0.82, bubble: 'stuck?' }] },
  { name: 'Cleo', color: '#c9ccd3', ink: '#000', offsetMs: 4300, route: [{ x: 0.5, y: 0.85 }, { x: 0.2, y: 0.5 }, { x: 0.46, y: 0.4, bubble: '✓' }, { x: 0.78, y: 0.5 }] },
  { name: 'Dev', color: '#8fb0ff', ink: '#000', offsetMs: 6600, route: [{ x: 0.06, y: 0.82 }, { x: 0.24, y: 0.18, bubble: 'stuck?' }, { x: 0.58, y: 0.5 }, { x: 0.4, y: 0.9 }] },
  { name: 'Eve', color: '#ff7a33', ink: '#000', offsetMs: 8800, route: [{ x: 0.94, y: 0.4 }, { x: 0.74, y: 0.12 }, { x: 0.6, y: 0.7, bubble: '✓' }, { x: 0.86, y: 0.9 }] }
];

export const easeExpo = (t: number): number => {
  if (t <= 0) {
    return 0;
  }

  if (t >= 1) {
    return 1;
  }

  const raw = t < 0.5 ? EXPO_BASE ** (2 * EXPO_POWER * t - EXPO_POWER) / 2 : (2 - EXPO_BASE ** (-2 * EXPO_POWER * t + EXPO_POWER)) / 2;
  return raw;
};

const still = (cursor: AiCursor): Frame => ({ x: cursor.route[0].x, y: cursor.route[0].y, click: null, bubble: null });

export const frameAt = (cursor: AiCursor, timeMs: number, reducedMotion: boolean): Frame => {
  if (reducedMotion) {
    return still(cursor);
  }

  const t = (((timeMs + cursor.offsetMs) % LOOP_MS) + LOOP_MS) % LOOP_MS;
  const index = Math.floor(t / SEGMENT_MS);
  const local = (t % SEGMENT_MS) / SEGMENT_MS;
  const from = cursor.route[index];
  const to = cursor.route[(index + 1) % cursor.route.length];

  if (local < MOVE_SHARE) {
    const k = easeExpo(local / MOVE_SHARE);
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, click: null, bubble: null };
  }

  const pause = (local - MOVE_SHARE) / (1 - MOVE_SHARE);

  return { x: to.x, y: to.y, click: pause < CLICK_SHARE ? pause / CLICK_SHARE : null, bubble: to.bubble ?? null };
};
