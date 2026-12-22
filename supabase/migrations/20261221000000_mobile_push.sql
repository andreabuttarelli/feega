begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table public.mobile_devices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  token text not null unique check (char_length(token) between 10 and 200),
  settings jsonb not null default '{}'::jsonb,
  viewing_chat text,
  viewing_until timestamptz,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index mobile_devices_user_idx on public.mobile_devices (user_id);

alter table public.mobile_devices enable row level security;

create policy mobile_devices_select on public.mobile_devices
  for select to authenticated
  using (org_id in (select public.auth_org_ids()) and user_id = auth.uid());

create policy mobile_devices_insert on public.mobile_devices
  for insert to authenticated
  with check (org_id in (select public.auth_org_ids()) and user_id = auth.uid());

create policy mobile_devices_update on public.mobile_devices
  for update to authenticated
  using (org_id in (select public.auth_org_ids()) and user_id = auth.uid())
  with check (org_id in (select public.auth_org_ids()) and user_id = auth.uid());

create policy mobile_devices_delete on public.mobile_devices
  for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.mobile_devices from public, anon, authenticated;
grant select, insert, update, delete on public.mobile_devices to authenticated;
grant select, delete on public.mobile_devices to service_role;

create table public.mobile_push_sends (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  device_id uuid references public.mobile_devices (id) on delete set null,
  ticket_id text,
  kind text not null,
  sent_at timestamptz not null default now(),
  checked_at timestamptz
);

create index mobile_push_sends_user_idx on public.mobile_push_sends (user_id, sent_at desc);
create index mobile_push_sends_unchecked_idx on public.mobile_push_sends (sent_at) where checked_at is null and ticket_id is not null;

alter table public.mobile_push_sends enable row level security;

revoke all on public.mobile_push_sends from public, anon, authenticated;
grant select, insert, update, delete on public.mobile_push_sends to service_role;

commit;
