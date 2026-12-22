import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const MIGRATIONS = ['20261220120000_feega_ai_credits.sql', '20261222140000_feega_ai_credit_holds.sql'].map((name) => join(process.cwd(), 'supabase/migrations', name));
const ORG = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG = '22222222-2222-4222-8222-222222222222';
const USER = '33333333-3333-4333-8333-333333333333';
const NO_LIMITS = { orgMinute: 1000, orgDay: 100000, userMinute: 1000, userDay: 100000 };

const STUBS = `
  create role anon; create role authenticated; create role service_role;
  create table public.orgs (id uuid primary key);
  create table public.credit_ledger (
    id uuid primary key default gen_random_uuid(),
    org_id uuid not null,
    kind text not null check (kind in ('grant', 'debit')),
    source text not null,
    amount integer not null check (amount > 0),
    note text,
    stripe_event_id text unique,
    stripe_checkout_id text,
    expires_at timestamptz,
    created_at timestamptz not null default now()
  );
  insert into public.orgs values ('${ORG}'), ('${OTHER_ORG}');
`;

let db: PGlite;

type Limits = typeof NO_LIMITS;

const buy = (org: string, credits: number, source = 'one_time_purchase') =>
  db.query(`insert into public.credit_ledger (org_id, kind, source, amount) values ($1, 'grant', $2, $3)`, [org, source, credits]);

const reserve = async (id: string, credits: number, { org = ORG, user = USER, limits = NO_LIMITS }: { org?: string; user?: string | null; limits?: Limits } = {}): Promise<string> => {
  const { rows } = await db.query<{ outcome: string }>('select * from public.reserve_ai_credits($1, $2, $3, $4, $5, $6, $7, $8, $9)', [org, user, id, 'claude-sonnet-5-6', credits, limits.orgMinute, limits.orgDay, limits.userMinute, limits.userDay]);

  return rows[0].outcome;
};

const settle = async (id: string, millicredits: number): Promise<number> => (await db.query<{ taken: number }>('select public.settle_ai_credits($1, $2) as taken', [id, millicredits])).rows[0].taken;

const release = async (id: string): Promise<boolean> => (await db.query<{ released: boolean }>('select public.release_ai_credits($1) as released', [id])).rows[0].released;

const balance = async (org = ORG): Promise<number> =>
  (await db.query<{ total: number }>(`select coalesce(sum(case when kind = 'grant' then amount else -amount end), 0)::int as total from public.credit_ledger where org_id = $1`, [org])).rows[0].total;

const debits = async (): Promise<number> => (await db.query<{ n: number }>(`select count(*)::int as n from public.credit_ledger where kind = 'debit'`)).rows[0].n;

const age = (id: string, interval: string) => db.query(`update public.ai_request_holds set created_at = now() - $2::interval where request_id = $1`, [id, interval]);

beforeEach(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  for (const path of MIGRATIONS) {
    await db.exec(readFileSync(path, 'utf8'));
  }
});

describe('reserving credits before the model is called', () => {
  it('holds the credits while the request runs, so a second one cannot spend them', async () => {
    await buy(ORG, 100);

    expect(await reserve('r1', 80)).toBe('ok');
    expect(await reserve('r2', 80)).toBe('insufficient');
  });

  it('never lets many requests at once reserve more than the balance', async () => {
    await buy(ORG, 300);

    const outcomes = await Promise.all(Array.from({ length: 5 }, (_, n) => reserve(`burst-${n}`, 100)));

    expect(outcomes.filter((outcome) => outcome === 'ok')).toHaveLength(3);
    expect(outcomes.filter((outcome) => outcome === 'insufficient')).toHaveLength(2);
  });

  it('gives the credits back when the request is released', async () => {
    await buy(ORG, 100);
    await reserve('r1', 100);

    expect(await release('r1')).toBe(true);
    expect(await release('r1')).toBe(false);
    expect(await reserve('r2', 100)).toBe('ok');
  });

  it('does not count free credits as spendable', async () => {
    await buy(ORG, 500, 'promo');
    await buy(ORG, 500, 'welcome');
    await buy(ORG, 500, 'signup_grant');

    expect(await reserve('r1', 1)).toBe('insufficient');
  });

  it('spends only what was paid when free credits sit in the same balance', async () => {
    await buy(ORG, 500, 'promo');
    await buy(ORG, 100);

    expect(await reserve('r1', 100)).toBe('ok');
    expect(await settle('r1', 100_000)).toBe(100);
    expect(await reserve('r2', 1)).toBe('insufficient');
  });

  it('refuses the balance of another team', async () => {
    await buy(OTHER_ORG, 1000);

    expect(await reserve('r1', 10)).toBe('insufficient');
  });
});

describe('settling after the model answered', () => {
  it('charges the real cost and frees the rest of the hold', async () => {
    await buy(ORG, 100);
    await reserve('r1', 100);

    expect(await settle('r1', 30_000)).toBe(30);
    expect(await balance()).toBe(70);
    expect(await reserve('r2', 70)).toBe('ok');
  });

  it('charges a request once however many times it is settled', async () => {
    await buy(ORG, 100);
    await reserve('r1', 50);

    expect(await settle('r1', 20_000)).toBe(20);
    expect(await settle('r1', 20_000)).toBe(0);
    expect(await settle('r1', 50_000)).toBe(0);
    expect(await balance()).toBe(80);
    expect(await debits()).toBe(1);
  });

  it('carries a fraction of a credit to the next request instead of rounding every one up', async () => {
    await buy(ORG, 100);
    const taken: number[] = [];

    for (const id of ['a', 'b', 'c']) {
      await reserve(id, 1);
      taken.push(await settle(id, 400));
    }

    expect(taken).toEqual([0, 0, 1]);
    expect(await balance()).toBe(99);
  });

  it('never takes the balance below zero', async () => {
    await buy(ORG, 10);
    await reserve('r1', 10);

    expect(await settle('r1', 50_000)).toBe(10);
    expect(await balance()).toBe(0);
  });

  it('refuses to settle a request it never held', async () => {
    await expect(settle('ghost', 1000)).rejects.toThrow('unknown request');
  });
});

describe('limits against abuse', () => {
  it('stops one team after its requests per minute', async () => {
    await buy(ORG, 1000);
    const limits = { ...NO_LIMITS, orgMinute: 2 };

    expect(await reserve('a', 1, { limits })).toBe('ok');
    expect(await reserve('b', 1, { limits })).toBe('ok');
    expect(await reserve('c', 1, { limits })).toBe('org_minute');
  });

  it('stops one team after its requests per day, even when they were spread out', async () => {
    await buy(ORG, 1000);
    const limits = { ...NO_LIMITS, orgDay: 2 };
    await reserve('a', 1, { limits });
    await reserve('b', 1, { limits });
    await age('a', '2 hours');
    await age('b', '2 hours');

    expect(await reserve('c', 1, { limits })).toBe('org_day');
  });

  it('stops one person without stopping the team', async () => {
    await buy(ORG, 1000);
    const limits = { ...NO_LIMITS, userMinute: 1 };

    expect(await reserve('a', 1, { limits })).toBe('ok');
    expect(await reserve('b', 1, { limits })).toBe('user_minute');
    expect(await reserve('c', 1, { limits, user: '44444444-4444-4444-8444-444444444444' })).toBe('ok');
  });

  it('stops one person after their requests per day', async () => {
    await buy(ORG, 1000);
    const limits = { ...NO_LIMITS, userDay: 1 };
    await reserve('a', 1, { limits });
    await age('a', '2 hours');

    expect(await reserve('b', 1, { limits })).toBe('user_day');
  });

  it('counts released requests too, so retrying a refusal cannot dodge the limit', async () => {
    await buy(ORG, 1000);
    const limits = { ...NO_LIMITS, orgMinute: 1 };
    await reserve('a', 1, { limits });
    await release('a');

    expect(await reserve('b', 1, { limits })).toBe('org_minute');
  });
});

describe('the hourly reconcile', () => {
  const close = async (olderThan = '30 minutes') => (await db.query<{ settled: number; released: number; unbilled_millicredits: number }>('select * from public.close_stale_ai_holds($1::interval)', [olderThan])).rows[0];

  it('charges the hold of a request that was forwarded and never settled', async () => {
    await buy(ORG, 100);
    await reserve('r1', 40);
    await db.query(`select public.mark_ai_forwarded('r1')`);
    await age('r1', '2 hours');

    expect(await close()).toEqual({ settled: 1, released: 0, unbilled_millicredits: 40_000 });
    expect(await balance()).toBe(100);
  });

  it('charges only what was recorded while the reply streamed, and counts the rest as our loss', async () => {
    await buy(ORG, 100);
    await reserve('r1', 40);
    await db.query(`select public.mark_ai_forwarded('r1')`);
    await db.query(`select public.record_ai_progress('r1', 5000)`);
    await db.query(`select public.record_ai_progress('r1', 3000)`);
    await age('r1', '2 hours');

    expect(await close()).toEqual({ settled: 1, released: 0, unbilled_millicredits: 35_000 });
    expect(await balance()).toBe(95);
  });

  it('never records more progress than the hold reserved', async () => {
    await buy(ORG, 100);
    await reserve('r1', 10);
    await db.query(`select public.mark_ai_forwarded('r1')`);
    await db.query(`select public.record_ai_progress('r1', 99000)`);
    await age('r1', '2 hours');

    expect(await close()).toEqual({ settled: 1, released: 0, unbilled_millicredits: 0 });
    expect(await balance()).toBe(90);
  });

  it('frees the hold of a request that never reached the model', async () => {
    await buy(ORG, 100);
    await reserve('r1', 40);
    await age('r1', '2 hours');

    expect(await close()).toEqual({ settled: 0, released: 1, unbilled_millicredits: 0 });
    expect(await balance()).toBe(100);
  });

  it('leaves a request that is still running', async () => {
    await buy(ORG, 100);
    await reserve('r1', 40);
    await db.query(`select public.mark_ai_forwarded('r1')`);

    expect(await close()).toEqual({ settled: 0, released: 0, unbilled_millicredits: 0 });
  });

  it('never charges twice when it runs again, or after a late settle', async () => {
    await buy(ORG, 100);
    await reserve('r1', 40);
    await db.query(`select public.mark_ai_forwarded('r1')`);
    await db.query(`select public.record_ai_progress('r1', 10000)`);
    await age('r1', '2 hours');

    await close();
    await close();
    expect(await settle('r1', 20_000)).toBe(0);
    expect(await balance()).toBe(90);
    expect(await debits()).toBe(1);
  });
});

describe('who can call it', () => {
  it.each([
    ['reserve', `select * from public.reserve_ai_credits('${ORG}', null, 'x', 'm', 1, 1, 1, 1, 1)`],
    ['settle', `select public.settle_ai_credits('x', 1)`],
    ['release', `select public.release_ai_credits('x')`],
    ['forward mark', `select public.mark_ai_forwarded('x')`],
    ['progress', `select public.record_ai_progress('x', 1)`],
    ['stale close', `select * from public.close_stale_ai_holds('1 hour')`],
    ['spendable', `select public.ai_spendable('${ORG}')`],
    ['holds table', 'select * from public.ai_request_holds']
  ])('%s is closed to browser roles', async (_name, sql) => {
    await db.exec('set role authenticated');

    await expect(db.exec(sql)).rejects.toThrow(/permission denied/);

    await db.exec('reset role');
  });
});
