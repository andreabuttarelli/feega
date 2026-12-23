import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const MIGRATIONS = ['20261220120000_feega_ai_credits.sql', '20261222145000_feega_ai_credit_holds.sql', '20261223120000_feega_monthly_credits.sql', '20261224100000_credits_by_period.sql', '20261224110000_store_credits_by_period.sql', '20261225100000_store_trial_credits.sql', '20261225110000_trial_credits_machine_only.sql', '20261226100000_credits_new_product_only.sql'].map((name) => join(process.cwd(), 'supabase/migrations', name));

export const ORG = '11111111-1111-4111-8111-111111111111';

const NO_LIMITS = [1_000_000, 1_000_000, 1_000_000, 1_000_000];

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
  insert into public.orgs values ('${ORG}');
`;

export type LedgerDb = {
  grantPack: (credits: number) => Promise<void>;
  grantMonth: (credits: number, key: string, endsIn?: string) => Promise<boolean>;
  grantPeriod: (owed: number, key: string, periodKey: string, endsIn?: string) => Promise<boolean>;
  grantStore: (credits: number, transaction: string, endsIn: string, purchasedAgo: string) => Promise<boolean>;
  grantTrial: (credits: number, transaction: string, endsIn: string) => Promise<string>;
  revoke: (key: string) => Promise<number>;
  reserve: (requestId: string, credits: number, model?: string) => Promise<string>;
  settle: (requestId: string, millicredits: number) => Promise<number>;
  progress: (requestId: string, millicredits: number) => Promise<void>;
  forward: (requestId: string) => Promise<void>;
  closeStale: () => Promise<void>;
  spendable: () => Promise<number>;
  net: () => Promise<number>;
  buckets: () => Promise<{ monthly: number; extra: number; monthly_total: number; machine_used: number; ai_used: number }>;
  openHeld: () => Promise<number>;
  debited: () => Promise<number>;
  statusOf: (requestId: string) => Promise<string>;
  db: PGlite;
};

const one = async <T>(db: PGlite, sql: string, args: unknown[] = []): Promise<T> => (await db.query<T>(sql, args)).rows[0];

export async function openLedgerDb(): Promise<LedgerDb> {
  const db = new PGlite();
  await db.exec(STUBS);
  for (const path of MIGRATIONS) {
    await db.exec(readFileSync(path, 'utf8'));
  }

  return {
    db,
    grantPack: async (credits) => void (await db.query(`insert into public.credit_ledger (org_id, kind, source, amount) values ($1, 'grant', 'one_time_purchase', $2)`, [ORG, credits])),
    grantMonth: async (credits, key, endsIn = '20 days') => (await one<{ granted: boolean }>(db, 'select public.grant_monthly_credits($1, $2, $3, now() + $4::interval) as granted', [ORG, credits, key, endsIn])).granted,
    grantPeriod: async (owed, key, periodKey, endsIn = '20 days') => (await one<{ granted: boolean }>(db, 'select public.grant_monthly_credits($1, $2, $3, now() + $4::interval, $5) as granted', [ORG, owed, key, endsIn, periodKey])).granted,
    grantStore: async (credits, transaction, endsIn, purchasedAgo) => (await one<{ granted: boolean }>(db, 'select public.grant_store_credits($1, $2, $3, now() + $4::interval, now() - $5::interval) as granted', [ORG, credits, transaction, endsIn, purchasedAgo])).granted,
    grantTrial: async (credits, transaction, endsIn) => (await one<{ outcome: string }>(db, 'select public.grant_store_trial_credits($1, $2, $3, now() + $4::interval) as outcome', [ORG, credits, transaction, endsIn])).outcome,
    revoke: async (key) => (await one<{ taken: number }>(db, 'select public.revoke_monthly_credits($1, 1, 1) as taken', [key])).taken,
    reserve: async (requestId, credits, model = 'machine') => (await one<{ outcome: string }>(db, 'select * from public.reserve_ai_credits($1, null, $2, $3, $4, $5, $6, $7, $8)', [ORG, requestId, model, credits, ...NO_LIMITS])).outcome,
    settle: async (requestId, millicredits) => (await one<{ taken: number }>(db, 'select public.settle_ai_credits($1, $2) as taken', [requestId, millicredits])).taken,
    progress: async (requestId, millicredits) => void (await db.query('select public.record_ai_progress($1, $2)', [requestId, millicredits])),
    forward: async (requestId) => void (await db.query('select public.mark_ai_forwarded($1)', [requestId])),
    closeStale: async () => void (await db.query(`select * from public.close_stale_ai_holds('-1 second'::interval)`)),
    spendable: async () => (await one<{ n: number }>(db, 'select public.ai_spendable($1) as n', [ORG])).n,
    net: async () => (await one<{ n: number }>(db, 'select public.credit_total_net($1) as n', [ORG])).n,
    buckets: async () => one<{ monthly: number; extra: number; monthly_total: number; machine_used: number; ai_used: number }>(db, 'select * from public.org_credit_buckets($1)', [ORG]),
    openHeld: async () => (await one<{ n: number }>(db, `select coalesce(sum(reserved), 0)::integer as n from public.ai_request_holds where status = 'open'`)).n,
    statusOf: async (requestId) => (await one<{ status: string }>(db, 'select status from public.ai_request_holds where request_id = $1', [requestId]))?.status ?? 'none',
    debited: async () => (await one<{ n: number }>(db, `select coalesce(sum(amount), 0)::integer as n from public.credit_ledger where kind = 'debit' and source = 'ai_usage'`)).n
  };
}
