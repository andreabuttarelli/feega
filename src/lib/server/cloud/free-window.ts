import { env } from '$env/dynamic/private';

export const DEFAULT_FREE_CLOUD_UNTIL = '2027-02-11';
export const FREE_CLOUD_WARNING_DAYS = 14;

const MS_PER_DAY = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const startOf = (isoDate: string): number => Date.parse(`${isoDate}T00:00:00Z`);

export function freeCloudUntil(): string | null {
  const raw = env.FREE_CLOUD_UNTIL;
  if (raw === undefined) {
    return DEFAULT_FREE_CLOUD_UNTIL;
  }

  const value = raw.trim();
  if (value === '') {
    return null;
  }
  if (!ISO_DATE.test(value) || Number.isNaN(startOf(value))) {
    console.warn(`[free-cloud] FREE_CLOUD_UNTIL "${raw}" is not an ISO date, using ${DEFAULT_FREE_CLOUD_UNTIL}`);
    return DEFAULT_FREE_CLOUD_UNTIL;
  }

  return value;
}

function endMs(): number | null {
  const until = freeCloudUntil();

  return until ? startOf(until) : null;
}

export function freeWindowOpen(nowMs: number): boolean {
  const end = endMs();

  return end !== null && nowMs < end;
}

export function freeWindowDaysLeft(nowMs: number): number | null {
  const end = endMs();
  if (end === null || nowMs >= end) {
    return null;
  }

  const days = Math.ceil((end - nowMs) / MS_PER_DAY);

  return days <= FREE_CLOUD_WARNING_DAYS ? days : null;
}
