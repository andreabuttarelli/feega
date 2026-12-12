begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.crm_contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  company text check (char_length(company) <= 200),
  role text check (char_length(role) <= 200),
  email text check (char_length(email) <= 320),
  website text check (char_length(website) <= 500),
  source_url text check (char_length(source_url) <= 1000),
  profile_url text check (char_length(profile_url) <= 1000),
  country text check (char_length(country) <= 100),
  tags text[] not null default '{}',
  stage text not null default 'lead' check (stage in ('lead', 'contacted', 'replied', 'call_booked', 'call_done', 'trial', 'paying', 'lost')),
  next_action text check (char_length(next_action) <= 300),
  next_action_at date,
  score smallint check (score between 1 and 5),
  notes text not null default '' check (char_length(notes) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_contacted_at timestamptz
);

create table if not exists public.crm_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  contact_id uuid not null references public.crm_contacts (id) on delete cascade,
  kind text not null check (kind in ('email_sent', 'reply', 'call', 'note', 'stage_change')),
  body text not null default '' check (char_length(body) <= 20000),
  at timestamptz not null default now()
);

create index if not exists crm_contacts_org_next_action_idx on public.crm_contacts (org_id, next_action_at);
create index if not exists crm_events_contact_at_idx on public.crm_events (contact_id, at desc);
create index if not exists crm_events_org_idx on public.crm_events (org_id);

alter table public.crm_contacts enable row level security;
alter table public.crm_events enable row level security;

revoke all on public.crm_contacts from public, anon, authenticated;
revoke all on public.crm_events from public, anon, authenticated;
grant select, insert, update, delete on public.crm_contacts to service_role;
grant select, insert, update, delete on public.crm_events to service_role;

commit;
