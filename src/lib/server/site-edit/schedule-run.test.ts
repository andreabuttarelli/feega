import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

const publishChanges = vi.fn();
vi.mock('./publish', () => ({ publishChanges: (...args: unknown[]) => publishChanges(...args) }));
vi.mock('./sites', () => ({ sitesOf: async () => [{ origin: 'https://a.test', orgId: 'org-1' }] }));

const { runDue } = await import('./schedule-run');

const MINUTE = 60_000;
const NOW = new Date('2026-12-22T12:00:00Z');
const STATUS_OK = 200;
const STATUS_REFUSED = 409;

type Row = { id: string; org_id: string; origin: string; status: string; run_at: string; started_at: string | null; created_by_name: string; created_by_email: string; surface: string; snapshot: unknown[]; error: string | null };

function row(over: Partial<Row>): Row {
  return { id: 's1', org_id: 'org-1', origin: 'https://a.test', status: 'scheduled', run_at: '2026-12-22T11:00:00Z', started_at: null, created_by_name: 'Ada', created_by_email: 'ada@a.test', surface: 'page', snapshot: [{}], error: null, ...over };
}

function fakeDb(rows: Row[]): SupabaseClient {
  const from = () => ({
    update(values: Partial<Row>) {
      const tests: ((r: Row) => boolean)[] = [];
      const run = () => {
        const hit = rows.filter((r) => tests.every((t) => t(r)));
        hit.forEach((r) => Object.assign(r, values));
        return { data: hit.map((r) => ({ ...r })), error: null };
      };
      const chain = {
        eq: (column: keyof Row, value: unknown) => (tests.push((r) => r[column] === value), chain),
        lte: (column: keyof Row, value: string) => (tests.push((r) => String(r[column]) <= value), chain),
        lt: (column: keyof Row, value: string) => (tests.push((r) => r[column] !== null && String(r[column]) < value), chain),
        select: () => Promise.resolve(run()),
        then: (resolve: (value: unknown) => unknown) => resolve(run())
      };
      return chain;
    }
  });
  return { from } as unknown as SupabaseClient;
}

function deps(rows: Row[]) {
  const tell = vi.fn().mockResolvedValue(undefined);
  return { tell, deps: { db: fakeDb(rows), hubFor: async () => null, now: () => NOW, tell } };
}

describe('scheduled publish', () => {
  it('publishes a due schedule once, even when two runs overlap', async () => {
    publishChanges.mockReset().mockResolvedValue({ status: STATUS_OK, body: {} });
    const rows = [row({})];
    const { deps: d } = deps(rows);

    await runDue(d);
    await runDue(d);

    expect(publishChanges).toHaveBeenCalledTimes(1);
  });

  it('never publishes a schedule again that has been running for over 15 minutes', async () => {
    publishChanges.mockReset().mockResolvedValue({ status: STATUS_OK, body: {} });
    const rows = [row({ status: 'running', started_at: new Date(NOW.getTime() - 20 * MINUTE).toISOString() })];
    const { deps: d } = deps(rows);

    await runDue(d);

    expect(publishChanges).not.toHaveBeenCalled();
    expect(rows[0].status).toBe('failed');
  });

  it('tells the person when a run was interrupted', async () => {
    const rows = [row({ status: 'running', started_at: new Date(NOW.getTime() - 20 * MINUTE).toISOString() })];
    const { deps: d, tell } = deps(rows);

    await runDue(d);

    expect(tell).toHaveBeenCalledWith(expect.objectContaining({ email: 'ada@a.test', origin: 'https://a.test' }), expect.stringMatching(/interrupted/i));
  });

  it('tells the person when a scheduled publish fails', async () => {
    publishChanges.mockReset().mockResolvedValue({ status: STATUS_REFUSED, body: { error: 'Branch is protected' } });
    const { deps: d, tell } = deps([row({})]);

    await runDue(d);

    expect(tell).toHaveBeenCalledWith(expect.objectContaining({ email: 'ada@a.test' }), 'Branch is protected');
  });

  it('does not tell anyone when the publish worked', async () => {
    publishChanges.mockReset().mockResolvedValue({ status: STATUS_OK, body: {} });
    const { deps: d, tell } = deps([row({})]);

    await runDue(d);

    expect(tell).not.toHaveBeenCalled();
  });

  it('still settles the schedule when telling the person fails', async () => {
    publishChanges.mockReset().mockResolvedValue({ status: STATUS_REFUSED, body: { error: 'nope' } });
    const rows = [row({})];
    const { deps: d, tell } = deps(rows);
    tell.mockRejectedValue(new Error('mail down'));

    await runDue(d);

    expect(rows[0].status).toBe('failed');
  });
});
