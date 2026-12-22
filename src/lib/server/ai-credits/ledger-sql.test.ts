import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const MIGRATION = join(process.cwd(), 'supabase/migrations/20261220120000_feega_ai_credits.sql');
const ORG = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG = '22222222-2222-4222-8222-222222222222';

const STUBS = `
  create role anon; create role authenticated; create role service_role;
  create table public.credit_ledger (
    id uuid primary key default gen_random_uuid(),
    org_id uuid not null,
    kind text not null check (kind in ('grant', 'debit')),
    source text not null,
    amount integer not null check (amount > 0),
    note text,
    stripe_event_id text unique,
    stripe_checkout_id text,
    created_at timestamptz not null default now()
  );
`;

let db: PGlite;

const balance = async (org: string): Promise<number> => {
  const { rows } = await db.query<{ total: number }>(
    `select coalesce(sum(case when kind = 'grant' then amount else -amount end), 0)::int as total from public.credit_ledger where org_id = $1`,
    [org]
  );

  return rows[0].total;
};

const grant = async (org: string, credits: number, checkout: string): Promise<boolean> => {
  const { rows } = await db.query<{ granted: boolean }>('select public.grant_checkout_credits($1, $2, $3) as granted', [org, credits, checkout]);

  return rows[0].granted;
};

const debit = async (org: string, credits: number, request: string): Promise<number> => {
  const { rows } = await db.query<{ taken: number }>('select public.debit_credits($1, $2, $3) as taken', [org, credits, request]);

  return rows[0].taken;
};

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(readFileSync(MIGRATION, 'utf8'));
});

describe('grant_checkout_credits', () => {
  it('grants once however many times the same checkout is reconciled', async () => {
    expect(await grant(ORG, 1000, 'cs_paid')).toBe(true);
    expect(await grant(ORG, 1000, 'cs_paid')).toBe(false);

    expect(await balance(ORG)).toBe(1000);
  });

  it('shares its key with the Stripe Sync grant so the two never add up', async () => {
    await db.query(`insert into public.credit_ledger (org_id, kind, source, amount, stripe_event_id) values ($1, 'grant', 'one_time_purchase', 2000, 'checkout:cs_synced')`, [OTHER_ORG]);

    expect(await grant(OTHER_ORG, 2000, 'cs_synced')).toBe(false);
    expect(await balance(OTHER_ORG)).toBe(2000);
  });

  it('refuses a grant of nothing', async () => {
    await expect(grant(ORG, 0, 'cs_zero')).rejects.toThrow();
  });
});

describe('debit_credits', () => {
  it('takes what was asked while the balance covers it', async () => {
    expect(await debit(ORG, 300, 'req-a')).toBe(300);
    expect(await balance(ORG)).toBe(700);
  });

  it('takes a request only once however many times it is retried', async () => {
    expect(await debit(ORG, 100, 'req-b')).toBe(100);
    expect(await debit(ORG, 100, 'req-b')).toBe(100);

    expect(await balance(ORG)).toBe(600);
  });

  it('never takes the balance below zero', async () => {
    expect(await debit(ORG, 5000, 'req-big')).toBe(600);
    expect(await balance(ORG)).toBe(0);
  });

  it('takes nothing from an empty balance and writes no row', async () => {
    const before = await db.query('select 1 from public.credit_ledger where org_id = $1', [ORG]);

    expect(await debit(ORG, 50, 'req-empty')).toBe(0);

    const after = await db.query('select 1 from public.credit_ledger where org_id = $1', [ORG]);
    expect(after.rows.length).toBe(before.rows.length);
  });

  it('does not touch the balance of another org', async () => {
    expect(await balance(OTHER_ORG)).toBe(2000);
  });

  it('is closed to the browser roles', async () => {
    const { rows } = await db.query<{ anon: boolean; authenticated: boolean; service: boolean }>(
      `select has_function_privilege('anon', 'public.debit_credits(uuid, integer, text)', 'execute') as anon,
              has_function_privilege('authenticated', 'public.debit_credits(uuid, integer, text)', 'execute') as authenticated,
              has_function_privilege('service_role', 'public.debit_credits(uuid, integer, text)', 'execute') as service`
    );

    expect(rows[0]).toEqual({ anon: false, authenticated: false, service: true });
  });
});
