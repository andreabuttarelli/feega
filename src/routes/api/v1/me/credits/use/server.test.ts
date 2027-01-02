import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/cli-auth', () => ({ openOrg: vi.fn() }));

import { GET } from './+server';
import { openOrg } from '$lib/server/cli-auth';

const filters: [string, ...unknown[]][] = [];
let rows: { amount: number; created_at: string }[] = [];

const db = {
  from: (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const name of ['select', 'eq', 'gte', 'order']) {
      chain[name] = (...args: unknown[]) => (filters.push([name, ...args]), chain);
    }
    chain.range = async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null });
    filters.push(['from', table]);

    return chain;
  }
};

const call = async (by: string) => {
  const url = new URL(`https://feega.test/api/v1/me/credits/use?by=${by}`);

  return (GET as (event: unknown) => Promise<Response>)({ request: new Request(url, { headers: { authorization: 'Bearer good' } }), url });
};

const debit = (created_at: string, amount = 1) => ({ created_at, amount });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2027-01-06T12:00:00.000Z') });
  filters.length = 0;
  rows = [];
  vi.mocked(openOrg).mockResolvedValue({ call: { supabase: db, user: { id: 'user-1' }, orgId: 'org-1', apiKey: undefined } } as never);
});

afterEach(() => void vi.useRealTimers());

describe('GET /api/v1/me/credits/use', () => {
  it('counts only what the caller org spent', async () => {
    await call('day');

    expect(filters).toEqual(expect.arrayContaining([['from', 'credit_ledger'], ['eq', 'org_id', 'org-1'], ['eq', 'kind', 'debit'], ['eq', 'source', 'ai_usage']]));
  });

  it('gives a fixed number of days, the quiet ones at zero', async () => {
    rows = [debit('2027-01-06T01:00:00.000Z', 3), debit('2027-01-06T09:00:00.000Z', 2), debit('2027-01-04T10:00:00.000Z', 4)];

    const { by, periods } = await (await call('day')).json();

    expect(by).toBe('day');
    expect(periods).toHaveLength(30);
    expect(periods.slice(-3)).toEqual([{ start: '2027-01-04', credits: 4 }, { start: '2027-01-05', credits: 0 }, { start: '2027-01-06', credits: 5 }]);
  });

  it('groups by week from Monday and by month', async () => {
    rows = [debit('2027-01-04T00:00:00.000Z', 1), debit('2027-01-03T23:00:00.000Z', 2), debit('2026-12-31T10:00:00.000Z', 4)];

    const weeks = (await (await call('week')).json()).periods;
    const months = (await (await call('month')).json()).periods;

    expect(weeks).toHaveLength(12);
    expect(weeks.slice(-2)).toEqual([{ start: '2026-12-28', credits: 6 }, { start: '2027-01-04', credits: 1 }]);
    expect(months).toHaveLength(12);
    expect(months.slice(-2)).toEqual([{ start: '2026-12-01', credits: 4 }, { start: '2027-01-01', credits: 3 }]);
  });

  it('leaves out a period it could not read in full', async () => {
    rows = [...Array.from({ length: 19_999 }, () => debit('2027-01-06T01:00:00.000Z')), debit('2027-01-05T10:00:00.000Z'), debit('2027-01-05T09:00:00.000Z')];

    const { periods } = await (await call('day')).json();

    expect(periods).toEqual([{ start: '2027-01-06', credits: 19_999 }]);
  });

  it('refuses a grouping it does not know', async () => {
    expect((await call('year')).status).toBe(400);
  });

  it('turns away a caller without a valid token', async () => {
    vi.mocked(openOrg).mockResolvedValue({ error: Response.json({ error: 'Invalid or expired token' }, { status: 401 }) } as never);

    expect((await call('day')).status).toBe(401);
  });
});
