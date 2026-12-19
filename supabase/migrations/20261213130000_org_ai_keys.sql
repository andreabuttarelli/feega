begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.org_ai_keys (
  org_id uuid primary key references public.orgs (id) on delete cascade,
  key_hash text not null,
  secret_id uuid not null,
  created_at timestamptz not null default now()
);

alter table public.org_ai_keys enable row level security;

revoke all on public.org_ai_keys from anon, authenticated;

create or replace function public.org_ai_key_save(p_org uuid, p_hash text, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
begin
  select secret_id into v_secret from public.org_ai_keys where org_id = p_org for update;

  if v_secret is null then
    v_secret := vault.create_secret(p_key, 'org_ai_key:' || p_org::text);
    insert into public.org_ai_keys (org_id, key_hash, secret_id) values (p_org, p_hash, v_secret);
    return;
  end if;

  perform vault.update_secret(v_secret, p_key);
  update public.org_ai_keys set key_hash = p_hash where org_id = p_org;
end;
$$;

create or replace function public.org_ai_key_find(p_org uuid)
returns table (key_hash text, key text)
language sql
security definer
set search_path = ''
stable
as $$
  select k.key_hash, s.decrypted_secret
  from public.org_ai_keys k
  join vault.decrypted_secrets s on s.id = k.secret_id
  where k.org_id = p_org;
$$;

revoke all on function public.org_ai_key_save(uuid, text, text) from public, anon, authenticated;
revoke all on function public.org_ai_key_find(uuid) from public, anon, authenticated;

grant execute on function public.org_ai_key_save(uuid, text, text) to service_role;
grant execute on function public.org_ai_key_find(uuid) to service_role;

commit;
