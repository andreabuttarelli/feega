begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.proactive_projects (
  project_id uuid primary key references public.team_projects (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  state jsonb not null,
  lease_until timestamptz
);

create table if not exists public.proactive_events (
  project_id uuid not null references public.proactive_projects (project_id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  dedupe_key text not null check (char_length(dedupe_key) between 1 and 200),
  app text not null,
  event text not null,
  content text not null check (char_length(content) <= 600),
  received_at timestamptz not null default now(),
  primary key (project_id, dedupe_key)
);

create table if not exists public.proactive_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.proactive_projects (project_id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  dedupe_key text not null check (char_length(dedupe_key) between 1 and 200),
  kind text not null check (kind in ('work', 'tell')),
  state text not null check (state in ('waiting', 'starting', 'running', 'done', 'failed', 'expired')),
  agent text not null,
  woke_by text not null,
  routine_id text,
  content text not null default '',
  line text not null default '',
  result text check (result in ('proposed', 'nothing', 'failed')),
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  moved_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  tokens int check (tokens >= 0),
  in_chat boolean not null default false,
  ai_spent int not null default 0,
  charged int check (charged >= 0),
  machine_id text,
  machine_from int not null default 0,
  settled boolean not null default false,
  unique (project_id, dedupe_key)
);

create table if not exists public.proactive_looks (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.proactive_projects (project_id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  looked_at timestamptz not null default now(),
  slot text not null,
  unique (project_id, slot)
);

create table if not exists public.proactive_claims (
  org_id uuid not null references public.orgs (id) on delete cascade,
  dedupe_key text not null check (char_length(dedupe_key) between 1 and 200),
  project_id uuid not null references public.proactive_projects (project_id) on delete cascade,
  claimed_at timestamptz not null default now(),
  primary key (org_id, dedupe_key)
);

create table if not exists public.proactive_consents (
  org_id uuid not null references public.orgs (id) on delete cascade,
  toolkit text not null,
  user_id uuid not null,
  given_at timestamptz not null default now(),
  primary key (org_id, toolkit)
);

create table if not exists public.proactive_ai_holds (
  request_id text primary key,
  run_id uuid not null references public.proactive_runs (id) on delete cascade,
  millicredits int not null check (millicredits >= 0)
);

create table if not exists public.proactive_run_reads (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.proactive_runs (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  tool text not null check (char_length(tool) between 1 and 200),
  outcome text not null check (outcome in ('answered', 'refused', 'too_large')),
  chars int not null check (chars >= 0),
  read_at timestamptz not null default now()
);

create index if not exists proactive_run_reads_run_idx on public.proactive_run_reads (run_id);
create index if not exists proactive_run_reads_org_idx on public.proactive_run_reads (org_id);
create index if not exists proactive_ai_holds_run_idx on public.proactive_ai_holds (run_id);
create index if not exists proactive_projects_org_idx on public.proactive_projects (org_id);
create index if not exists proactive_events_org_idx on public.proactive_events (org_id);
create index if not exists proactive_runs_org_idx on public.proactive_runs (org_id, created_at);
create index if not exists proactive_looks_idx on public.proactive_looks (project_id, looked_at);
create index if not exists proactive_looks_org_idx on public.proactive_looks (org_id);

alter table public.proactive_projects enable row level security;
alter table public.proactive_events enable row level security;
alter table public.proactive_runs enable row level security;
alter table public.proactive_looks enable row level security;
alter table public.proactive_ai_holds enable row level security;
alter table public.proactive_claims enable row level security;
alter table public.proactive_run_reads enable row level security;
alter table public.proactive_consents enable row level security;

revoke all on public.proactive_projects, public.proactive_events, public.proactive_runs, public.proactive_looks, public.proactive_ai_holds, public.proactive_claims, public.proactive_consents, public.proactive_run_reads from anon, authenticated;

create or replace function public.proactive_month(
  _org uuid, _project uuid, _month timestamptz, _run_credits int, _look_credits int
) returns table (project bigint, team bigint)
language sql security definer set search_path = '' as $$
  with counted as (
    select project_id, coalesce(charged, greatest(_run_credits, ai_spent)) as credits
      from public.proactive_runs
     where org_id = _org and (state in ('starting', 'running') or started_at >= _month)
     union all
    select project_id, _look_credits from public.proactive_looks where org_id = _org and looked_at >= _month
  )
  select coalesce(sum(credits) filter (where project_id = _project), 0)::bigint, coalesce(sum(credits), 0)::bigint from counted;
$$;

create or replace function public.proactive_hold_ai(_run uuid, _request text, _millicredits int, _cap int) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.proactive_runs where id = _run for update;
  if not found or (select coalesce(sum(millicredits), 0) from public.proactive_ai_holds where run_id = _run) + _millicredits > _cap then
    return false;
  end if;
  insert into public.proactive_ai_holds (request_id, run_id, millicredits) values (_request, _run, _millicredits);
  return true;
end;
$$;

create or replace function public.proactive_settle_ai(_request text, _millicredits int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  held uuid;
begin
  update public.proactive_ai_holds set millicredits = greatest(_millicredits, 0) where request_id = _request returning run_id into held;
  if held is null then
    return;
  end if;
  update public.proactive_runs set ai_spent = (select sum(millicredits) from public.proactive_ai_holds where run_id = held) where id = held;
end;
$$;

create or replace function public.proactive_claim_run(
  _run uuid, _now timestamptz, _since timestamptz,
  _project_runs int, _team_runs int, _project_minutes int, _team_minutes int, _run_minutes int,
  _project_tokens int, _team_tokens int, _run_tokens int,
  _month timestamptz, _project_credits int, _team_credits int, _run_credits int, _look_credits int
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  target public.proactive_runs%rowtype;
  team_count int;
  team_minutes_used int;
  team_tokens_used bigint;
  project_count int;
  project_minutes_used int;
  project_tokens_used bigint;
  month_project bigint;
  month_team bigint;
begin
  select * into target from public.proactive_runs where id = _run;
  if not found then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('proactive:' || target.org_id::text, 0));

  if not exists (select 1 from public.proactive_runs where id = _run and state = 'waiting') then
    return false;
  end if;
  if exists (select 1 from public.proactive_runs where project_id = target.project_id and state in ('starting', 'running') and moved_at <> _now) then
    return false;
  end if;

  select project, team into month_project, month_team from public.proactive_month(target.org_id, target.project_id, _month, _run_credits, _look_credits);
  if month_project + _run_credits > _project_credits or month_team + _run_credits > _team_credits then
    return false;
  end if;

  select count(*), coalesce(sum(minutes), 0), coalesce(sum(spent), 0),
         count(*) filter (where project_id = target.project_id),
         coalesce(sum(minutes) filter (where project_id = target.project_id), 0),
         coalesce(sum(spent) filter (where project_id = target.project_id), 0)
    into team_count, team_minutes_used, team_tokens_used, project_count, project_minutes_used, project_tokens_used
    from (
      select project_id,
             case when finished_at is null or started_at is null then _run_minutes
                  else least(_run_minutes, ceil(extract(epoch from finished_at - started_at) / 60)::int + 5) end as minutes,
             case when finished_at is null or tokens is null then _run_tokens else tokens end as spent
        from public.proactive_runs
       where org_id = target.org_id and (state in ('starting', 'running') or started_at >= _since)
    ) counted;

  if team_count >= _team_runs or project_count >= _project_runs
     or team_minutes_used + _run_minutes > _team_minutes or project_minutes_used + _run_minutes > _project_minutes
     or team_tokens_used + _run_tokens > _team_tokens or project_tokens_used + _run_tokens > _project_tokens then
    return false;
  end if;

  update public.proactive_runs set state = 'starting', moved_at = _now where id = _run;
  return true;
end;
$$;

create or replace function public.proactive_claim_look(
  _org uuid, _project uuid, _at timestamptz, _slot text, _since timestamptz, _project_cap int, _team_cap int,
  _month timestamptz, _project_credits int, _team_credits int, _run_credits int, _look_credits int
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  inserted int;
  month_project bigint;
  month_team bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('proactive:' || _org::text, 0));

  select project, team into month_project, month_team from public.proactive_month(_org, _project, _month, _run_credits, _look_credits);
  if month_project + _look_credits > _project_credits or month_team + _look_credits > _team_credits then
    return false;
  end if;

  if (select count(*) from public.proactive_looks where org_id = _org and looked_at >= _since) >= _team_cap
     or (select count(*) from public.proactive_looks where project_id = _project and looked_at >= _since) >= _project_cap then
    return false;
  end if;

  insert into public.proactive_looks (org_id, project_id, looked_at, slot) values (_org, _project, _at, _slot)
  on conflict (project_id, slot) do nothing;
  get diagnostics inserted = row_count;
  return inserted > 0;
end;
$$;

revoke all on function public.proactive_month(uuid, uuid, timestamptz, int, int) from public, anon, authenticated;
revoke all on function public.proactive_hold_ai(uuid, text, int, int) from public, anon, authenticated;
revoke all on function public.proactive_settle_ai(text, int) from public, anon, authenticated;
revoke all on function public.proactive_claim_run(uuid, timestamptz, timestamptz, int, int, int, int, int, int, int, int, timestamptz, int, int, int, int) from public, anon, authenticated;
revoke all on function public.proactive_claim_look(uuid, uuid, timestamptz, text, timestamptz, int, int, timestamptz, int, int, int, int) from public, anon, authenticated;
grant execute on function public.proactive_month(uuid, uuid, timestamptz, int, int) to service_role;
grant execute on function public.proactive_hold_ai(uuid, text, int, int) to service_role;
grant execute on function public.proactive_settle_ai(text, int) to service_role;
grant execute on function public.proactive_claim_run(uuid, timestamptz, timestamptz, int, int, int, int, int, int, int, int, timestamptz, int, int, int, int) to service_role;
grant execute on function public.proactive_claim_look(uuid, uuid, timestamptz, text, timestamptz, int, int, timestamptz, int, int, int, int) to service_role;

commit;
