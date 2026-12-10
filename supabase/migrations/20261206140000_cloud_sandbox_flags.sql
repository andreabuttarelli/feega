begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.cloud_sandbox_flags (
  id uuid primary key default gen_random_uuid(),
  subject_kind text not null check (subject_kind in ('user', 'org')),
  subject_id uuid not null,
  reason text not null check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null
);

create unique index if not exists cloud_sandbox_flags_open_idx
  on public.cloud_sandbox_flags (subject_kind, subject_id)
  where resolved_at is null;

create index if not exists cloud_sandbox_flags_resolved_by_idx on public.cloud_sandbox_flags (resolved_by);
create index if not exists cloud_sandbox_flags_resolved_idx on public.cloud_sandbox_flags (resolved_at) where resolved_at is not null;

alter table public.cloud_sandbox_flags enable row level security;

revoke all on public.cloud_sandbox_flags from anon, authenticated;

commit;
