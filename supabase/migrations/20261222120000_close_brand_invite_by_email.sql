begin;

set local lock_timeout = '5s';
set local statement_timeout = '30s';

do $$
begin
  if to_regclass('public.brand_invites') is not null then
    drop policy if exists "brand_invites invitee read" on public.brand_invites;
  end if;

  if to_regprocedure('public.accept_brand_invite(uuid)') is not null then
    revoke execute on function public.accept_brand_invite(uuid) from authenticated;
  end if;
end
$$;

commit;
