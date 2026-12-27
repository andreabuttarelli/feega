import type { Checkpoint } from './snapshot';

export const KEEP_LAST = 50;
export const KEEP_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export function toDrop(newestFirst: Checkpoint[], now: number): Checkpoint[] {
  const older = newestFirst.slice(KEEP_LAST);
  const seen = new Set<number>();

  return older.filter((one) => {
    const day = Math.floor(one.at / DAY_MS);
    if (now - one.at > KEEP_DAYS * DAY_MS || seen.has(day)) {
      return true;
    }
    seen.add(day);

    return false;
  });
}
