create table public.mobile_session_codes (
  code_hash text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  target text not null,
  expires_at timestamptz not null,
  used_at timestamptz
);

create index mobile_session_codes_expires_idx on public.mobile_session_codes (expires_at);

alter table public.mobile_session_codes enable row level security;

create policy mobile_session_codes_insert on public.mobile_session_codes
  for insert to authenticated
  with check (user_id = auth.uid() and org_id in (select public.auth_org_ids()));

create function public.take_mobile_session_code (p_hash text)
returns table (target text, user_id uuid, org_id uuid, expires_at timestamptz)
language sql
security definer
set search_path = public
as $$
  update public.mobile_session_codes
     set used_at = now()
   where code_hash = p_hash
     and used_at is null
     and expires_at > now()
  returning target, user_id, org_id, expires_at;
$$;

revoke all on function public.take_mobile_session_code (text) from public;
grant execute on function public.take_mobile_session_code (text) to anon, authenticated;
