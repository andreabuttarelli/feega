import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const SCRIPTS = [
  'supabase/canvas-migrations/20260929_feega_plan_grants.sql',
  'supabase/canvas-migrations/20261112_credits_never_expire.sql',
  'supabase/migrations/20261219150000_billing_from_stripe_sync.sql',
  'supabase/migrations/20261223130000_feega_addon_subscriptions.sql'
].map((path) => join(ROOT, path));

const ORG = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG = '22222222-2222-4222-8222-222222222222';
const CUSTOMER = 'cus_1';
const FAR_FUTURE = 1893456000;

const STUBS = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create function auth.role() returns text language sql stable as $$ select 'service_role' $$;
  create table public.orgs (id uuid primary key, stripe_customer_id text, stripe_subscription_id text);
  create function public.auth_org_ids() returns setof uuid language sql stable as $$ select id from public.orgs $$;
  create table public.credit_ledger (
    id bigserial primary key,
    org_id uuid not null references public.orgs(id),
    kind text not null, source text not null, amount integer not null check (amount > 0),
    stripe_event_id text unique, stripe_checkout_id text, stripe_invoice_id text, expires_at timestamptz
  );
  create schema stripe;
  create table stripe.prices (_raw_data jsonb, id text generated always as (_raw_data->>'id') stored primary key);
  create table stripe.subscriptions (
    _raw_data jsonb,
    id text generated always as (_raw_data->>'id') stored primary key,
    customer text generated always as (_raw_data->>'customer') stored,
    status text generated always as (_raw_data->>'status') stored,
    items jsonb generated always as (_raw_data->'items') stored,
    trial_end bigint generated always as ((_raw_data->>'trial_end')::bigint) stored,
    cancel_at bigint generated always as ((_raw_data->>'cancel_at')::bigint) stored,
    cancel_at_period_end boolean generated always as ((_raw_data->>'cancel_at_period_end')::boolean) stored,
    current_period_end bigint generated always as ((_raw_data->>'current_period_end')::bigint) stored,
    latest_invoice text generated always as (_raw_data->>'latest_invoice') stored,
    schedule text generated always as (_raw_data->>'schedule') stored,
    created bigint generated always as ((_raw_data->>'created')::bigint) stored,
    _last_synced_at timestamptz default now()
  );
  create table stripe.subscription_schedules (
    _raw_data jsonb,
    id text generated always as (_raw_data->>'id') stored primary key,
    phases jsonb generated always as (_raw_data->'phases') stored
  );
  create table stripe.invoices (
    _raw_data jsonb,
    id text generated always as (_raw_data->>'id') stored primary key,
    customer text generated always as (_raw_data->>'customer') stored,
    status text generated always as (_raw_data->>'status') stored,
    amount_paid bigint generated always as ((_raw_data->>'amount_paid')::bigint) stored,
    currency text generated always as (_raw_data->>'currency') stored,
    created bigint generated always as ((_raw_data->>'created')::bigint) stored,
    status_transitions jsonb generated always as (_raw_data->'status_transitions') stored
  );
  create table stripe.checkout_sessions (_raw_data jsonb, id text generated always as (_raw_data->>'id') stored primary key);
  insert into public.orgs (id, stripe_customer_id) values ('${ORG}', '${CUSTOMER}'), ('${OTHER_ORG}', 'cus_2');
`;

let db: PGlite;

type Sub = { id: string; status?: string; lookupKey?: string; priceId?: string; created?: number; metadata?: Record<string, string>; customer?: string };

const subscribe = (sub: Sub) =>
  db.query('insert into stripe.subscriptions (_raw_data) values ($1) on conflict (id) do update set _raw_data = excluded._raw_data', [
    {
      id: sub.id,
      customer: sub.customer ?? CUSTOMER,
      status: sub.status ?? 'active',
      created: sub.created ?? 1,
      current_period_end: FAR_FUTURE,
      metadata: sub.metadata ?? {},
      items: { data: [{ id: `si_${sub.id}`, quantity: 1, price: { id: sub.priceId ?? `price_${sub.id}`, lookup_key: sub.lookupKey ?? null, currency: 'eur', recurring: { interval: 'month' } } }] }
    }
  ]);

const PRO_META = { app: 'feega', org_id: ORG, credits: '500' };
const CREDITS_META = { app: 'feega', org_id: ORG, feega_kind: 'ai_credits', plan: 'credits_20' };

const pro = (over: Sub = { id: 'sub_pro' }) => subscribe({ metadata: PRO_META, lookupKey: 'feega_pro_bands_monthly_eur_v2', created: 100, ...over });
const credits = (over: Sub = { id: 'sub_credits' }) => subscribe({ metadata: CREDITS_META, lookupKey: 'feega_credits_20_eur', created: 200, ...over });

const column = async (sql: string, args: unknown[] = []): Promise<unknown[]> => (await db.query<Record<string, unknown>>(sql, args)).rows.map((row) => Object.values(row)[0]);

const proIds = () => column('select id from public.billing_subscriptions where org_id = $1 order by id', [ORG]);

const addOns = () => column(`select kind || ':' || id from public.billing_addon_subscriptions where org_id = $1 order by 1`, [ORG]);

const linked = async () => (await column('select stripe_subscription_id from public.orgs where id = $1', [ORG]))[0];

const paidInvoice = (id: string, metadata: Record<string, string>) =>
  db.query('insert into stripe.invoices (_raw_data) values ($1)', [
    {
      id,
      status: 'paid',
      currency: 'eur',
      billing_reason: 'subscription_cycle',
      parent: { subscription_details: { metadata } },
      lines: { data: [{ pricing: { price_details: { price: 'price_x' } }, period: { end: FAR_FUTURE } }] }
    }
  ]);

const ledger = () => column(`select stripe_event_id || '=' || amount from public.credit_ledger order by id`);

beforeEach(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  for (const path of SCRIPTS) {
    await db.exec(readFileSync(path, 'utf8'));
  }
});

describe('a team with Pro and AI credits', () => {
  it('reads Pro as the subscription even when the credits one is newer', async () => {
    await pro();
    await credits();

    expect(await proIds()).toEqual(['sub_pro']);
    expect(await addOns()).toEqual(['ai_credits:sub_credits']);
  });

  it('reads Pro whichever one Stripe synced first', async () => {
    await credits();
    await pro();

    expect(await proIds()).toEqual(['sub_pro']);
  });

  it('keeps the credits subscription out of the seat reconcile list', async () => {
    await credits();

    expect(await proIds()).toEqual([]);
    expect(await addOns()).toEqual(['ai_credits:sub_credits']);
  });

  it('tells an add-on by its price when the metadata is missing', async () => {
    await credits({ id: 'sub_bare', metadata: { app: 'feega', org_id: ORG } });

    expect(await proIds()).toEqual([]);
    expect(await addOns()).toEqual(['ai_credits:sub_bare']);
  });

  it('keeps compute apart from credits', async () => {
    await credits();
    await subscribe({ id: 'sub_compute', metadata: { app: 'feega', org_id: ORG, feega_kind: 'compute' }, lookupKey: 'feega_compute_25_eur' });

    expect(await addOns()).toEqual(['ai_credits:sub_credits', 'compute:sub_compute']);
  });

  it('shows a team only its own subscriptions', async () => {
    await credits({ id: 'sub_other', customer: 'cus_2', metadata: { ...CREDITS_META, org_id: OTHER_ORG } });

    expect(await addOns()).toEqual([]);
  });

  it('does not let the credits subscription take over the Pro link', async () => {
    await pro();
    expect(await linked()).toBe('sub_pro');

    await credits();

    expect(await linked()).toBe('sub_pro');
  });

  it('does not unlink Pro when the credits subscription is canceled', async () => {
    await pro();
    await credits();
    await credits({ id: 'sub_credits', status: 'canceled' });

    expect(await linked()).toBe('sub_pro');
  });

  it('still unlinks Pro when Pro itself is canceled', async () => {
    await pro();
    await pro({ id: 'sub_pro', status: 'canceled' });

    expect(await linked()).toBeNull();
  });

  it('leaves a credits-only team with no Pro link', async () => {
    await credits();

    expect(await linked()).toBeNull();
  });
});

describe('grants from the Stripe Sync invoice trigger', () => {
  it('still grants a paid Pro invoice', async () => {
    await paidInvoice('in_pro', PRO_META);

    expect(await ledger()).toEqual(['invoice:in_pro=500']);
  });

  it('does not grant a credits invoice, even one carrying a credits value', async () => {
    await paidInvoice('in_credits', { ...CREDITS_META, credits: '2000' });

    expect(await ledger()).toEqual([]);
  });
});
