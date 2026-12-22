import { Answer, type HeardClick } from './clicks-heard';
import type { Log } from './editor-watch';

const UNANSWERED = 3;
const LAST = 5;
const WITHIN_MS = 30_000;

type Timed = HeardClick & { at: number };

export function clickWatch({ log, stuck, now = Date.now }: { log: Log; stuck: () => void; now?: () => number }) {
  let recent: Timed[] = [];

  return (click: HeardClick) => {
    const at = now();
    recent = [...recent.filter((one) => at - one.at < WITHIN_MS), { ...click, at }].slice(-LAST);
    const misses = recent.filter(({ answer }) => answer === Answer.Nothing);
    if (misses.length < UNANSWERED) {
      return;
    }
    log('clicks-unanswered', { clicks: misses.map(({ on, x, y, drew }) => ({ on, x, y, drew })) });
    recent = [];
    stuck();
  };
}
