import { LOADING_FACE_CYCLE } from './avatar-faces';
import { BLINK_HOLD_MS, GLANCE, HOLD_MAX_MS, HOLD_MIN_MS, Look, REST, type Eyes } from './glance';

export const PAUSE_MIN_MS = 1500;
export const PAUSE_MAX_MS = 5000;

const BLINK_UNDER = 0.45;
const GLANCE_UNDER = 0.75;
const EXPRESSION_HOLD = 2;
const GLANCES = [Look.Up, Look.UpRight, Look.UpLeft, Look.Down, Look.Left, Look.Right];

export type Beat = { eyes: Eyes; face: string | null; pauseMs: number; holdMs: number };

const between = (low: number, high: number, draw: number): number => Math.round(low + (high - low) * draw);

const oneOf = <T>(choices: T[], draw: number): T => choices[Math.min(choices.length - 1, Math.floor(draw * choices.length))];

export function nextBeat(rest: string, random: () => number): Beat {
  const pauseMs = between(PAUSE_MIN_MS, PAUSE_MAX_MS, random());
  const kind = random();

  if (kind < BLINK_UNDER) {
    return { eyes: GLANCE[Look.Blink], face: null, pauseMs, holdMs: BLINK_HOLD_MS };
  }

  const holdMs = between(HOLD_MIN_MS, HOLD_MAX_MS, random());
  if (kind < GLANCE_UNDER) {
    return { eyes: GLANCE[oneOf(GLANCES, random())], face: null, pauseMs, holdMs };
  }

  return { eyes: REST, face: oneOf<string>(LOADING_FACE_CYCLE.filter((face) => face !== rest), random()), pauseMs, holdMs: holdMs * EXPRESSION_HOLD };
}

const wantsStill = (): boolean => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export function keepAlive(node: Element | null, rest: () => string, show: (eyes: Eyes, face: string | null) => void, random: () => number = Math.random): () => void {
  if (wantsStill()) {
    return () => {};
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  let onScreen = true;

  const wait = () => {
    const beat = nextBeat(rest(), random);
    timer = setTimeout(() => {
      show(beat.eyes, beat.face);
      timer = setTimeout(() => {
        show(REST, null);
        wait();
      }, beat.holdMs);
    }, beat.pauseMs);
  };
  const sync = () => {
    const seen = onScreen && document.visibilityState === 'visible';
    if (seen && timer === undefined) {
      wait();
    }
    if (!seen) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
  const watcher = node && globalThis.IntersectionObserver ? new IntersectionObserver(([entry]) => ((onScreen = entry.isIntersecting), sync())) : null;
  watcher?.observe(node!);
  document.addEventListener('visibilitychange', sync);
  sync();

  return () => {
    clearTimeout(timer);
    watcher?.disconnect();
    document.removeEventListener('visibilitychange', sync);
  };
}
