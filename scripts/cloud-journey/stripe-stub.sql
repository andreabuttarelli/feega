drop schema if exists stripe cascade;
create schema stripe;
create table stripe.subscriptions (
  _raw_data jsonb, _last_synced_at timestamptz default now(),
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
  created bigint generated always as ((_raw_data->>'created')::bigint) stored
);
create table stripe.invoices (
  _raw_data jsonb, _last_synced_at timestamptz default now(),
  id text generated always as (_raw_data->>'id') stored primary key,
  customer text generated always as (_raw_data->>'customer') stored,
  status text generated always as (_raw_data->>'status') stored,
  amount_paid bigint generated always as ((_raw_data->>'amount_paid')::bigint) stored,
  currency text generated always as (_raw_data->>'currency') stored,
  created bigint generated always as ((_raw_data->>'created')::bigint) stored,
  status_transitions jsonb generated always as (_raw_data->'status_transitions') stored
);
create table stripe.subscription_schedules (_raw_data jsonb, _last_synced_at timestamptz default now(), id text generated always as (_raw_data->>'id') stored primary key, phases jsonb generated always as (_raw_data->'phases') stored);
create table stripe.checkout_sessions (_raw_data jsonb, _last_synced_at timestamptz default now(), id text generated always as (_raw_data->>'id') stored primary key);
create table stripe.prices (_raw_data jsonb, _last_synced_at timestamptz default now(), id text generated always as (_raw_data->>'id') stored primary key);
create table stripe.subscription_items (_raw_data jsonb, _last_synced_at timestamptz default now(), id text generated always as (_raw_data->>'id') stored primary key);
