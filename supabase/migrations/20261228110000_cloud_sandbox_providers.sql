begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.cloud_sandboxes'::regclass
      and conname = 'cloud_sandboxes_provider_check'
      and pg_get_constraintdef(oid) like '%agent37%'
  ) then
    return;
  end if;

  alter table public.cloud_sandboxes drop constraint if exists cloud_sandboxes_provider_check;
  alter table public.cloud_sandboxes
    add constraint cloud_sandboxes_provider_check check (provider in ('vercel', 'agent37')) not valid;
  alter table public.cloud_sandboxes validate constraint cloud_sandboxes_provider_check;
end
$$;

create table if not exists public.cloud_tarball_tickets (
  hash text primary key check (char_length(hash) = 64),
  org_id uuid not null references public.orgs (id) on delete cascade,
  repo text not null check (char_length(repo) <= 200),
  sha text not null check (sha ~ '^[0-9a-f]{6,64}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists cloud_tarball_tickets_expires_idx on public.cloud_tarball_tickets (expires_at);

alter table public.cloud_tarball_tickets enable row level security;

commit;
