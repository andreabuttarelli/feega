import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { selfHostPlan } from './db-migrate.mjs';

export const SUPABASE_STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  create function auth.role() returns text language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon')
  $$;
  grant usage on schema auth to anon, authenticated, service_role;

  create schema storage;
  create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
  $$;
  alter table storage.objects enable row level security;

  create schema realtime;
  create table realtime.messages (id bigserial primary key, topic text, extension text);
  create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
  alter table realtime.messages enable row level security;
  create publication supabase_realtime;

  create schema extensions;
  create function extensions.jsonb_matches_schema(schema json, instance jsonb) returns boolean language sql immutable as $$ select true $$;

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
`;

export const PGLITE_HAS_NO_PGVECTOR = [
  [/create extension if not exists vector with schema extensions;/g, ''],
  [/\bvector\(1536\)/g, 'text']
];

export async function loadSchema(db) {
  await db.exec(SUPABASE_STUBS);
  for (const { file, dir, recordedAs } of selfHostPlan()) {
    const sql = PGLITE_HAS_NO_PGVECTOR.reduce((s, [from, to]) => s.replace(from, to), readFileSync(join(dir, file), 'utf8'));
    try {
      await db.exec(sql);
    } catch (e) {
      throw new Error(`${recordedAs}: ${e.message}`);
    }
  }
}
