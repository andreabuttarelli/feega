import type { ActivityRow } from './stats-insights';

export const WIDE_DAYS = 120;

const MS_PER_DAY = 86_400_000;
const WINDOW_TTL_MS = 60_000;

type Window = { since: number; expires: number; pending: Promise<ActivityRow[]> };

export function activityWindow(fetchSince: (since: string) => Promise<ActivityRow[]>, clock: () => number = Date.now) {
  let kept: Window | null = null;

  const fill = (since: number): Window => {
    const own: Window = { since, expires: clock() + WINDOW_TTL_MS, pending: fetchSince(new Date(since).toISOString()) };
    own.pending.catch(() => (kept = kept === own ? null : kept));
    return own;
  };

  return async (since: string): Promise<ActivityRow[]> => {
    const wanted = Date.parse(since);
    const now = clock();

    if (wanted >= now - MS_PER_DAY) {
      return fetchSince(since);
    }

    if (!kept || kept.expires <= now || kept.since > wanted) {
      kept = fill(Math.min(wanted, now - WIDE_DAYS * MS_PER_DAY));
    }

    const rows = await kept.pending;

    return rows.filter((entry) => Date.parse(entry.created_at) >= wanted);
  };
}
