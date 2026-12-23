begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create or replace function public.credits_epoch() returns timestamptz
  language sql immutable set search_path = '' as $$
  select timestamptz '2026-12-01 00:00:00+00';
$$;

create or replace function public.monthly_credits_ends_at(_org_id uuid) returns timestamptz
  language sql stable security definer set search_path = '' as $$
  select min(expires_at)
    from public.credit_ledger
    where org_id = _org_id and kind = 'grant' and source = 'monthly_credits' and expires_at > now() and created_at >= public.credits_epoch();
$$;

create or replace function public.monthly_credits_left(_org_id uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select greatest(0,
    coalesce((select sum(amount) from public.credit_ledger
      where org_id = _org_id and kind = 'grant' and source = 'monthly_credits' and expires_at > now() and created_at >= public.credits_epoch()), 0)
    - coalesce((select sum(month_part) from public.credit_ledger
      where org_id = _org_id and kind = 'debit' and month_expires_at > now() and created_at >= public.credits_epoch()), 0)
  )::integer;
$$;

create or replace function public.trial_credits_left(_org_id uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select greatest(0,
    coalesce((select sum(amount) from public.credit_ledger
      where org_id = _org_id and kind = 'grant' and source = 'trial_credits' and expires_at > now() and created_at >= public.credits_epoch()), 0)
    - coalesce((select sum(trial_part) from public.credit_ledger
      where org_id = _org_id and kind = 'debit' and trial_expires_at > now() and created_at >= public.credits_epoch()), 0)
  )::integer;
$$;

create or replace function public.trial_credits_ends_at(_org_id uuid) returns timestamptz
  language sql stable security definer set search_path = '' as $$
  select min(expires_at)
    from public.credit_ledger
    where org_id = _org_id and kind = 'grant' and source = 'trial_credits' and expires_at > now() and created_at >= public.credits_epoch();
$$;

create or replace function public.credit_total_net(_org_id uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case
    when kind = 'grant' then amount
    else -(amount
      - case when month_expires_at <= now() then month_part else 0 end
      - case when trial_expires_at <= now() then trial_part else 0 end)
  end), 0)::integer
  from public.credit_ledger
  where org_id = _org_id
    and created_at >= public.credits_epoch()
    and (kind = 'debit' or expires_at is null or expires_at > now());
$$;

create or replace function public.credit_purchased_net(_org_id uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select (
    coalesce(sum(amount) filter (
      where kind = 'grant'
        and source in ('one_time_purchase', 'subscription_renewal', 'monthly_credits')
        and (expires_at is null or expires_at > now())
    ), 0)
    - coalesce(sum(amount - trial_part - case when month_expires_at <= now() then month_part else 0 end) filter (
      where kind = 'debit' and source in ('ai_usage', 'refund')
    ), 0)
  )::integer
  from public.credit_ledger
  where org_id = _org_id and created_at >= public.credits_epoch();
$$;

revoke execute on function public.credits_epoch() from public, anon, authenticated;
revoke execute on function public.monthly_credits_ends_at(uuid) from public, anon, authenticated;
revoke execute on function public.monthly_credits_left(uuid) from public, anon, authenticated;
revoke execute on function public.trial_credits_left(uuid) from public, anon, authenticated;
revoke execute on function public.trial_credits_ends_at(uuid) from public, anon, authenticated;
revoke execute on function public.credit_total_net(uuid) from public, anon, authenticated;
revoke execute on function public.credit_purchased_net(uuid) from public, anon, authenticated;

commit;
