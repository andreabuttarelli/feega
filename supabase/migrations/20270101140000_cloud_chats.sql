begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.cloud_chats (
  id uuid primary key,
  org_id uuid not null references public.orgs (id) on delete cascade,
  project_id uuid not null references public.team_projects (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  agent_name text check (char_length(agent_name) <= 60),
  machine_chat text check (char_length(machine_chat) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cloud_chat_turns (
  id bigint generated always as identity primary key,
  chat_id uuid not null references public.cloud_chats (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  mid text not null check (char_length(mid) > 0 and char_length(mid) <= 80),
  role text not null check (role in ('user', 'assistant')),
  author_id uuid references auth.users (id) on delete set null,
  sealed text not null check (char_length(sealed) > 0 and char_length(sealed) <= 260000),
  moved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint cloud_chat_turns_chat_mid_role_key unique (chat_id, mid, role)
);

create index if not exists cloud_chats_project_updated_idx
  on public.cloud_chats (project_id, updated_at desc);
create index if not exists cloud_chats_org_idx
  on public.cloud_chats (org_id);
create index if not exists cloud_chat_turns_chat_id_idx
  on public.cloud_chat_turns (chat_id, id);
create index if not exists cloud_chat_turns_org_idx
  on public.cloud_chat_turns (org_id);

alter table public.cloud_chats enable row level security;
alter table public.cloud_chat_turns enable row level security;

revoke all on public.cloud_chats from anon, authenticated;
revoke all on public.cloud_chat_turns from anon, authenticated;

create or replace function public.cloud_chat_list(p_project uuid, p_limit integer)
returns table (
  id uuid, org_id uuid, project_id uuid, created_by uuid, agent_name text, machine_chat text,
  created_at timestamptz, updated_at timestamptz, first_mid text, first_sealed text, pending bigint
)
language sql stable security invoker set search_path = ''
as $$
  select chat.id, chat.org_id, chat.project_id, chat.created_by, chat.agent_name, chat.machine_chat,
    chat.created_at, chat.updated_at, opening.mid, opening.sealed,
    (select count(*) from public.cloud_chat_turns turn where turn.chat_id = chat.id and turn.moved_at is null)
  from public.cloud_chats chat
  left join lateral (
    select turn.mid, turn.sealed from public.cloud_chat_turns turn
    where turn.chat_id = chat.id and turn.role = 'user' order by turn.id limit 1
  ) opening on true
  where chat.project_id = p_project
  order by chat.updated_at desc
  limit p_limit;
$$;

revoke all on function public.cloud_chat_list(uuid, integer) from public, anon, authenticated;
grant execute on function public.cloud_chat_list(uuid, integer) to service_role;

commit;
