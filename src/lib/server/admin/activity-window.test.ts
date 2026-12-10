import { describe, expect, it, vi } from 'vitest';
import { WIDE_DAYS, activityWindow } from './activity-window';
import type { ActivityRow } from './stats-insights';

const NOW = Date.parse('2026-12-05T10:00:00Z');
const MS_PER_DAY = 86_400_000;

const row = (day: string): ActivityRow => ({ install_id: 'a', created_at: `${day}T12:00:00.000+00:00`, country: 'IT' });

const setup = () => {
  const fetch = vi.fn(async (since: string) => [row('2026-10-01'), row('2026-11-20'), row('2026-12-04')].filter((entry) => Date.parse(entry.created_at) >= Date.parse(since)));
  return { fetch, activity: activityWindow(fetch, () => NOW) };
};

describe('activity window', () => {
  it('fetches a wide window once and serves narrower requests from memory', async () => {
    const { fetch, activity } = setup();

    await activity('2026-11-06');
    const rows = await activity('2026-11-30');

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(new Date(NOW - WIDE_DAYS * MS_PER_DAY).toISOString());
    expect(rows.map((entry) => entry.created_at.slice(0, 10))).toEqual(['2026-12-04']);
  });

  it('fetches again when a request reaches back further than the window', async () => {
    const { fetch, activity } = setup();

    await activity('2026-11-06');
    await activity('2025-01-01');

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenLastCalledWith('2025-01-01T00:00:00.000Z');
  });

  it('fetches only the last minutes for a recent request', async () => {
    const { fetch, activity } = setup();
    const since = new Date(NOW - 30 * 60_000).toISOString();

    await activity(since);

    expect(fetch).toHaveBeenCalledWith(since);
  });

  it('refetches after the window expires', async () => {
    let now = NOW;
    const fetch = vi.fn(async () => [] as ActivityRow[]);
    const activity = activityWindow(fetch, () => now);

    await activity('2026-11-06');
    now += 61_000;
    await activity('2026-11-06');

    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
