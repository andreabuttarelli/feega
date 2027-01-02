const OFF = 'off';
const MINUTE_MS = 60_000;
const HOUR_MIN = 60;
const DAY_HOURS = 24;

const counted = (count: number, unit: string): string => `${count} ${unit}${count === 1 ? '' : 's'} ago`;

const agoOf = (minutes: number): string => {
  if (minutes < 1) {
    return 'just now';
  }
  if (minutes < HOUR_MIN) {
    return `${minutes} min ago`;
  }
  const hours = Math.floor(minutes / HOUR_MIN);

  return hours < DAY_HOURS ? counted(hours, 'hour') : counted(Math.floor(hours / DAY_HOURS), 'day');
};

export function lastSeenOf(at: string | null | undefined, now: number): string {
  const seen = Date.parse(at ?? '');
  if (Number.isNaN(seen)) {
    return OFF;
  }

  return `${OFF}, last seen ${agoOf(Math.max(0, Math.floor((now - seen) / MINUTE_MS)))}`;
}
