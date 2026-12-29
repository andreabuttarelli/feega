import { nextRun, parseCron } from '../../../../inspect/src/host/routines/cron';
import { RULES } from './rules';

const FALLBACK_ZONE = 'UTC';

export function zoneOf(zone: string): string {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });

    return zone;
  } catch {
    return FALLBACK_ZONE;
  }
}

const wallOf = (at: number, zone: string): number => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(at).map((part) => [part.type, Number(part.value)]));

  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second).getTime();
};

const instantOf = (wall: number, zone: string): number => {
  const guess = wall - (wallOf(wall, zone) - wall);

  return wall - (wallOf(guess, zone) - guess);
};

export function nextDue(schedule: string, zone: string, after: number): number | null {
  const spec = parseCron(schedule);
  const wall = spec ? nextRun(spec, wallOf(after, zone)) : null;

  return wall === null ? null : instantOf(wall, zone);
}

export const isQuiet = (at: number, zone: string): boolean => {
  const hour = new Date(wallOf(at, zone)).getHours();

  return hour < RULES.activeFromHour || hour >= RULES.activeToHour;
};
