import { nextRun, type CronSpec } from './cron';

export function isZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });

    return true;
  } catch {
    return false;
  }
}

export const wallOf = (at: number, zone: string): number => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(at).map((part) => [part.type, Number(part.value)]));

  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second).getTime();
};

const instantOf = (wall: number, zone: string): number => {
  const guess = wall - (wallOf(wall, zone) - wall);

  return wall - (wallOf(guess, zone) - guess);
};

export function nextIn(spec: CronSpec, after: number, zone: string | null): number | null {
  if (!zone) {
    return nextRun(spec, after);
  }
  const wall = nextRun(spec, wallOf(after, zone));

  return wall === null ? null : instantOf(wall, zone);
}
