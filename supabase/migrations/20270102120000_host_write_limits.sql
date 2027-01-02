begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

revoke update on public.hosts from anon, authenticated;
grant update (name, shared, remote_enabled, paired_at, pairing_code, revoked_at) on public.hosts to authenticated;

revoke update on public.host_members from anon, authenticated;
grant update (role, removed_at) on public.host_members to authenticated;

create or replace function public.hosts_guard_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  if old.revoked_at is not null and new.revoked_at is null then
    raise exception 'a removed computer stays removed' using errcode = '42501';
  end if;

  if old.owner_user_id is distinct from auth.uid()
    and (new.shared, new.remote_enabled, new.paired_at, new.pairing_code) is distinct from (old.shared, old.remote_enabled, old.paired_at, old.pairing_code) then
    raise exception 'only the owner can change this' using errcode = '42501';
  end if;

  return new;
end
$$;

drop trigger if exists hosts_guard_update on public.hosts;
create trigger hosts_guard_update before update on public.hosts
  for each row execute function public.hosts_guard_update();

commit;
