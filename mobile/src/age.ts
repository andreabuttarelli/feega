const MINUTE_MS = 60_000;
const HOUR_MIN = 60;
const DAY_MIN = 24 * HOUR_MIN;

export function ageOf(at: number, now: number): string {
  const minutes = Math.max(1, Math.round((now - at) / MINUTE_MS));
  if (minutes < HOUR_MIN) {
    return `${minutes}m`;
  }

  return minutes < DAY_MIN ? `${Math.round(minutes / HOUR_MIN)}h` : `${Math.round(minutes / DAY_MIN)}d`;
}
