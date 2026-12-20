begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table public.telegram_links (
  org_id uuid not null references public.orgs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  telegram_user_id bigint primary key,
  chat_id bigint not null,
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);

create index telegram_links_user_idx on public.telegram_links (user_id);

alter table public.telegram_links enable row level security;

create policy telegram_links_select on public.telegram_links
  for select to authenticated
  using (org_id in (select public.auth_org_ids()) and user_id = auth.uid());

create policy telegram_links_delete on public.telegram_links
  for delete to authenticated
  using (org_id in (select public.auth_org_ids()) and user_id = auth.uid());

revoke all on public.telegram_links from public, anon, authenticated;
grant select, delete on public.telegram_links to authenticated;
grant select, insert, update, delete on public.telegram_links to service_role;

create table public.telegram_link_tokens (
  token_hash text primary key,
  org_id uuid not null references public.orgs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index telegram_link_tokens_expires_idx on public.telegram_link_tokens (expires_at);

alter table public.telegram_link_tokens enable row level security;

revoke all on public.telegram_link_tokens from public, anon, authenticated;
grant select, insert, update, delete on public.telegram_link_tokens to service_role;

commit;
