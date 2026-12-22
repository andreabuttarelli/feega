import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const MIGRATIONS = ['20261220120000_feega_ai_credits.sql', '20261222140000_feega_ai_credit_holds.sql', '20261223120000_feega_monthly_credits.sql'].map((name) => join(process.cwd(), 'supabase/migrations', name));
const ORG = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG = '22222222-2222-4222-8222-222222222222';
const NO_LIMITS = { orgMinute: 1000, orgDay: 100000, userMinute: 1000, userDay: 100000 };

const STUBS = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create function auth.role() returns text language sql stable as $$ select 'service_role' $$;
  create table public.orgs (id uuid primary key);
  create function public.auth_org_ids() returns setof uuid language sql stable as $$ select id from public.orgs $$;
  create table public.credit_ledger (
    id uuid primary key default gen_random_uuid(),
    org_id uuid not null,
    kind text not null check (kind in ('grant', 'debit')),
    source text not null,
    amount integer not null check (amount > 0),
    note text,
    stripe_event_id text unique,
    stripe_checkout_id text,
    stripe_invoice_id text,
    expires_at timestamptz,
    created_at timestamptz not null default now()
  );
  insert into public.orgs values ('${ORG}'), ('${OTHER_ORG}');
`;

let db: PGlite;

const pack = (org: string, credits: number) => db.query(`insert into public.credit_ledger (org_id, kind, source, amount) values ($1, 'grant', 'one_time_purchase', $2)`, [org, credits]);

const month = async (org: string, credits: number, invoice: string, endsIn = '20 days'): Promise<boolean> =>
  (await db.query<{ granted: boolean }>(`select public.grant_monthly_credits($1, $2, $3, now() + $4::interval) as granted`, [org, credits, invoice, endsIn])).rows[0].granted;

const reserve = async (id: string, credits: number, org = ORG): Promise<string> =>
  (await db.query<{ outcome: string }>('select * from public.reserve_ai_credits($1, null, $2, $3, $4, $5, $6, $7, $8)', [org, id, 'claude-sonnet-5-6', credits, NO_LIMITS.orgMinute, NO_LIMITS.orgDay, NO_LIMITS.userMinute, NO_LIMITS.userDay])).rows[0].outcome;

const settle = async (id: string, millicredits: number): Promise<number> => (await db.query<{ taken: number }>('select public.settle_ai_credits($1, $2) as taken', [id, millicredits])).rows[0].taken;

const spend = async (id: string, credits: number, org = ORG): Promise<number> => {
  expect(await reserve(id, credits, org)).toBe('ok');

  return settle(id, credits * 1000);
};

const buckets = async (org = ORG): Promise<{ monthly: number; extra: number }> => {
  const { rows } = await db.query<{ monthly: number; extra: number }>('select monthly, extra from public.org_credit_buckets($1)', [org]);

  return rows[0];
};

const spendable = async (org = ORG): Promise<number> => (await db.query<{ n: number }>('select public.ai_spendable($1) as n', [org])).rows[0].n;

const expireMonth = async (invoice: string) => {
  await db.query(`update public.credit_ledger set expires_at = now() - interval '1 minute' where stripe_invoice_id = $1 and kind = 'grant'`, [invoice]);
  await db.query(`update public.credit_ledger set month_expires_at = now() - interval '1 minute' where kind = 'debit' and month_part > 0`);
};

beforeEach(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  for (const path of MIGRATIONS) {
    await db.exec(readFileSync(path, 'utf8'));
  }
});

describe('granting the month', () => {
  it('grants once per invoice however many times and in whatever order it arrives', async () => {
    expect(await month(ORG, 2000, 'in_1')).toBe(true);
    expect(await month(ORG, 2000, 'in_1')).toBe(false);
    expect(await month(ORG, 2000, 'in_1')).toBe(false);

    expect(await buckets()).toMatchObject({ monthly: 2000, extra: 0 });
  });

  it('shares its key with the Stripe Sync grant so the two never add up', async () => {
    await db.query(`insert into public.credit_ledger (org_id, kind, source, amount, stripe_event_id) values ($1, 'grant', 'subscription_renewal', 2000, 'invoice:in_synced')`, [ORG]);

    expect(await month(ORG, 2000, 'in_synced')).toBe(false);
  });

  it('grants nothing for a period that already ended', async () => {
    expect(await month(ORG, 2000, 'in_late', '-1 hour')).toBe(false);

    expect(await buckets()).toMatchObject({ monthly: 0, extra: 0 });
  });

  it('refuses a grant of nothing', async () => {
    await expect(month(ORG, 0, 'in_zero')).rejects.toThrow();
  });

  it('keeps the credits of one team away from another', async () => {
    await month(ORG, 2000, 'in_1');

    expect(await buckets(OTHER_ORG)).toMatchObject({ monthly: 0, extra: 0 });
  });

  it('is closed to the browser roles', async () => {
    const { rows } = await db.query<{ anon: boolean; authenticated: boolean; service: boolean }>(
      `select has_function_privilege('anon', 'public.grant_monthly_credits(uuid, integer, text, timestamptz)', 'execute') as anon,
              has_function_privilege('authenticated', 'public.grant_monthly_credits(uuid, integer, text, timestamptz)', 'execute') as authenticated,
              has_function_privilege('service_role', 'public.grant_monthly_credits(uuid, integer, text, timestamptz)', 'execute') as service`
    );

    expect(rows[0]).toEqual({ anon: false, authenticated: false, service: true });
  });
});

describe('spending the month before the packs', () => {
  it('draws the month first and the packs only after it runs out', async () => {
    await pack(ORG, 1000);
    await month(ORG, 300, 'in_1');

    expect(await spend('r1', 200)).toBe(200);
    expect(await buckets()).toEqual({ monthly: 100, extra: 1000 });

    expect(await spend('r2', 250)).toBe(250);
    expect(await buckets()).toEqual({ monthly: 0, extra: 850 });
  });

  it('lets the month expire with what was not used and keeps the packs', async () => {
    await pack(ORG, 1000);
    await month(ORG, 300, 'in_1');
    await spend('r1', 100);

    await expireMonth('in_1');

    expect(await buckets()).toEqual({ monthly: 0, extra: 1000 });
    expect(await spendable()).toBe(1000);
  });

  it('keeps what the packs paid for a request that outran the month', async () => {
    await pack(ORG, 1000);
    await month(ORG, 300, 'in_1');
    await spend('r1', 500);

    await expireMonth('in_1');

    expect(await buckets()).toEqual({ monthly: 0, extra: 800 });
  });

  it('spends nothing on an expired month with no packs behind it', async () => {
    await month(ORG, 300, 'in_1');
    await expireMonth('in_1');

    expect(await spendable()).toBe(0);
    expect(await reserve('r1', 1)).toBe('insufficient');
  });

  it('counts a new month on top of the packs after the old one expired', async () => {
    await pack(ORG, 1000);
    await month(ORG, 300, 'in_1');
    await spend('r1', 300);
    await expireMonth('in_1');

    await month(ORG, 300, 'in_2', '30 days');

    expect(await buckets()).toEqual({ monthly: 300, extra: 1000 });
  });

  it('adds an upgrade difference to the same month', async () => {
    await month(ORG, 2000, 'in_1');
    await spend('r1', 500);
    await month(ORG, 1500, 'in_up');

    expect(await buckets()).toMatchObject({ monthly: 3000 });
  });

  it('never lets many requests at once take more than the month and the packs hold', async () => {
    await pack(ORG, 100);
    await month(ORG, 200, 'in_1');

    const outcomes = await Promise.all(Array.from({ length: 8 }, (_, n) => reserve(`burst-${n}`, 100)));
    expect(outcomes.filter((outcome) => outcome === 'ok')).toHaveLength(3);

    const taken = await Promise.all(outcomes.flatMap((outcome, n) => (outcome === 'ok' ? [settle(`burst-${n}`, 100_000)] : [])));

    expect(taken.reduce((sum, credits) => sum + credits, 0)).toBe(300);
    expect(await spendable()).toBe(0);
    expect(await buckets()).toEqual({ monthly: 0, extra: 0 });
  });

  it('charges a request only once when it is settled twice', async () => {
    await month(ORG, 300, 'in_1');
    await reserve('r1', 100);

    expect(await settle('r1', 100_000)).toBe(100);
    expect(await settle('r1', 100_000)).toBe(0);
    expect(await buckets()).toMatchObject({ monthly: 200 });
  });

  it('does not spend free credits that sit beside the month', async () => {
    await db.query(`insert into public.credit_ledger (org_id, kind, source, amount) values ($1, 'grant', 'promo', 500)`, [ORG]);
    await month(ORG, 100, 'in_1');

    expect(await spendable()).toBe(100);
    expect(await spend('r1', 100)).toBe(100);
    expect(await reserve('r2', 1)).toBe('insufficient');
  });
});

describe('a refund', () => {
  const revoke = async (invoice: string, refunded: number, paid: number): Promise<number> =>
    (await db.query<{ taken: number }>('select public.revoke_monthly_credits($1, $2, $3) as taken', [invoice, refunded, paid])).rows[0].taken;

  it('takes back what is left of the invoice month', async () => {
    await month(ORG, 2000, 'in_1');
    await spend('r1', 500);

    expect(await revoke('in_1', 2000, 2000)).toBe(1500);
    expect(await buckets()).toMatchObject({ monthly: 0 });
  });

  it('takes back only the refunded share, once, however often it is asked', async () => {
    await month(ORG, 2000, 'in_1');

    expect(await revoke('in_1', 1000, 2000)).toBe(1000);
    expect(await revoke('in_1', 1000, 2000)).toBe(0);
    expect(await revoke('in_1', 2000, 2000)).toBe(1000);
    expect(await buckets()).toMatchObject({ monthly: 0 });
  });

  it('never takes the packs', async () => {
    await pack(ORG, 1000);
    await month(ORG, 2000, 'in_1');
    await spend('r1', 2000);

    expect(await revoke('in_1', 2000, 2000)).toBe(0);
    expect(await buckets()).toEqual({ monthly: 0, extra: 1000 });
  });

  it('takes nothing back once the month has expired', async () => {
    await month(ORG, 2000, 'in_1');
    await expireMonth('in_1');

    expect(await revoke('in_1', 2000, 2000)).toBe(0);
  });

  it('ignores an invoice that granted nothing', async () => {
    expect(await revoke('in_unknown', 2000, 2000)).toBe(0);
  });
});

describe('the ledger as it was before plans', () => {
  it('spends the packs exactly as before when no month exists', async () => {
    await pack(ORG, 100);

    expect(await spend('r1', 40)).toBe(40);
    expect(await buckets()).toEqual({ monthly: 0, extra: 60 });
  });
});
