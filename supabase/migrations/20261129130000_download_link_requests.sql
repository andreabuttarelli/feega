set lock_timeout = '5s';
set statement_timeout = '30s';

create table if not exists public.download_link_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text not null,
  ip_hash text not null
);

create index if not exists download_link_requests_email_created_at_idx on public.download_link_requests (email, created_at);
create index if not exists download_link_requests_ip_hash_created_at_idx on public.download_link_requests (ip_hash, created_at);

alter table public.download_link_requests enable row level security;

revoke all on public.download_link_requests from anon, authenticated;
