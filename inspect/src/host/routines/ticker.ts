import { parseCron } from './cron';
import { nextIn } from './zone';

export type Schedule = { id: string; enabled: boolean; schedule: string };

export type NextRuns = Record<string, number>;

export function tick(next: NextRuns, routines: Schedule[], now: number, zone: string | null = null): { fire: string[]; next: NextRuns } {
  const fire: string[] = [];
  const planned: NextRuns = {};

  for (const { id, enabled, schedule } of routines) {
    const spec = enabled ? parseCron(schedule) : null;
    const after = spec ? nextIn(spec, now, zone) : null;
    if (after === null) {
      continue;
    }

    if (next[id] !== undefined && next[id] <= now) {
      fire.push(id);
    }
    planned[id] = next[id] === undefined || next[id] <= now ? after : next[id];
  }

  return { fire, next: planned };
}
