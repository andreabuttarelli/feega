begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.crm_influencers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  platform text not null check (platform in ('youtube', 'newsletter', 'podcast', 'x', 'linkedin', 'tiktok', 'instagram', 'marketplace')),
  url text check (char_length(url) <= 1000),
  audience text check (char_length(audience) <= 500),
  topic text check (char_length(topic) <= 300),
  cost_eur numeric(10, 2) check (cost_eur >= 0),
  cost_note text check (char_length(cost_note) <= 1000),
  cost_status text not null default 'unknown' check (cost_status in ('public', 'estimated', 'unknown', 'asked')),
  cost_source_url text check (char_length(cost_source_url) <= 1000),
  contact_email text check (char_length(contact_email) <= 320),
  contact_url text check (char_length(contact_url) <= 1000),
  country text check (char_length(country) <= 100),
  fit_score smallint check (fit_score between 1 and 5),
  avg_views integer check (avg_views >= 0),
  reach integer check (reach >= 0),
  avg_comments integer check (avg_comments >= 0),
  engagement_rate numeric(5, 2) check (engagement_rate between 0 and 100),
  metrics_source_url text check (char_length(metrics_source_url) <= 1000),
  metrics_note text check (char_length(metrics_note) <= 1000),
  why text not null default '' check (char_length(why) <= 5000),
  notes text not null default '' check (char_length(notes) <= 20000),
  stage text not null default 'to_contact' check (stage in ('to_contact', 'asked_price', 'quoted', 'negotiating', 'booked', 'published', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_contacted_at timestamptz
);

create table if not exists public.crm_influencer_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  influencer_id uuid not null references public.crm_influencers (id) on delete cascade,
  kind text not null check (kind in ('email_sent', 'reply', 'note')),
  body text not null default '' check (char_length(body) <= 20000),
  at timestamptz not null default now()
);

create table if not exists public.crm_email_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  audience text not null check (audience in ('influencer', 'lead')),
  subject text not null check (char_length(subject) between 1 and 500),
  body text not null check (char_length(body) between 1 and 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists crm_influencers_org_fit_idx on public.crm_influencers (org_id, fit_score desc);
create index if not exists crm_influencer_events_influencer_at_idx on public.crm_influencer_events (influencer_id, at desc);
create index if not exists crm_influencer_events_org_idx on public.crm_influencer_events (org_id);
create index if not exists crm_email_templates_org_idx on public.crm_email_templates (org_id);

alter table public.crm_influencers enable row level security;
alter table public.crm_influencer_events enable row level security;
alter table public.crm_email_templates enable row level security;

revoke all on public.crm_influencers from public, anon, authenticated;
revoke all on public.crm_influencer_events from public, anon, authenticated;
revoke all on public.crm_email_templates from public, anon, authenticated;
grant select, insert, update, delete on public.crm_influencers to service_role;
grant select, insert, update, delete on public.crm_influencer_events to service_role;
grant select, insert, update, delete on public.crm_email_templates to service_role;

commit;
