set lock_timeout = '5s';
set statement_timeout = '30s';

create table if not exists public.cli_device_codes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  device_hash text not null unique,
  user_code text not null unique check (user_code ~ '^[A-Z]{4}-[A-Z]{4}$'),
  expires_at timestamptz not null,
  sealed_session text
);

create index if not exists cli_device_codes_expires_at_idx on public.cli_device_codes (expires_at);

alter table public.cli_device_codes enable row level security;

revoke all on public.cli_device_codes from anon, authenticated;
