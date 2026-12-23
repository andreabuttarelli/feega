begin;
set local lock_timeout = '5s';

create table public.mobile_session_codes (
  code_hash text primary key check (length(code_hash) = 64),
  user_id uuid not null references auth.users (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  target text not null check (target ~ '^https?://[^/?#]+/__feega/auth\?token=[^&#]+&next=(%2F|/)[^&#]*$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  check (expires_at <= created_at + interval '60 seconds')
);

create index mobile_session_codes_expires_idx on public.mobile_session_codes (expires_at);

create function public.mobile_session_code_stamp ()
returns trigger
language plpgsql
as $$
begin
  new.created_at := now();
  new.expires_at := now() + interval '60 seconds';
  new.used_at := null;
  return new;
end;
$$;

create trigger mobile_session_codes_stamp
  before insert on public.mobile_session_codes
  for each row execute function public.mobile_session_code_stamp ();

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
  delete from public.mobile_session_codes where created_at < now() - interval '1 hour';

  update public.mobile_session_codes
     set used_at = now()
   where code_hash = p_hash
     and used_at is null
     and expires_at > now()
  returning target, user_id, org_id, expires_at;
$$;

revoke all on function public.take_mobile_session_code (text) from public;
grant execute on function public.take_mobile_session_code (text) to anon, authenticated;

commit;
