begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.cloud_chat_pictures (
  id uuid primary key,
  org_id uuid not null references public.orgs (id) on delete cascade,
  project_id uuid not null references public.team_projects (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  chat_id uuid references public.cloud_chats (id) on delete cascade,
  mid text,
  position integer not null default 0,
  mime_type text not null,
  sealed text not null check (char_length(sealed) > 0),
  used_at timestamptz,
  created_at timestamptz not null default now(),
  constraint cloud_chat_pictures_position_check check (position >= 0 and position < 4),
  constraint cloud_chat_pictures_mid_check check (mid is null or (char_length(mid) > 0 and char_length(mid) <= 80)),
  constraint cloud_chat_pictures_mime_check check (mime_type like 'image/%')
);

create index if not exists cloud_chat_pictures_author_project_idx
  on public.cloud_chat_pictures (project_id, author_id, created_at desc);
create index if not exists cloud_chat_pictures_chat_idx
  on public.cloud_chat_pictures (chat_id) where chat_id is not null;
create index if not exists cloud_chat_pictures_unused_idx
  on public.cloud_chat_pictures (created_at) where used_at is null;

alter table public.cloud_chat_pictures enable row level security;

revoke all on public.cloud_chat_pictures from anon, authenticated;

create or replace function public.cloud_chat_save(
  p_chat_id uuid,
  p_org_id uuid,
  p_project_id uuid,
  p_author_id uuid,
  p_agent_name text,
  p_machine_chat text,
  p_now timestamptz,
  p_turns jsonb
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_project uuid;
  v_chat_id uuid;
  v_chat_project uuid;
  v_chat_author uuid;
  v_expected integer := 0;
  v_distinct integer := 0;
  v_bound integer := 0;
  v_id uuid;
  v_mid text;
begin
  if jsonb_typeof(p_turns) is distinct from 'array' then
    return false;
  end if;

  select chat.id, chat.project_id, chat.created_by
    into v_chat_id, v_chat_project, v_chat_author
  from public.cloud_chats chat
  where chat.id = p_chat_id and chat.org_id = p_org_id
  for update;

  if v_chat_id is not null and (v_chat_author is distinct from p_author_id or v_chat_project <> p_project_id) then
    return false;
  end if;

  v_project := coalesce(v_chat_project, p_project_id);
  if v_project is null then
    return false;
  end if;

  perform 1
  from public.team_projects project
  where project.id = v_project
    and project.org_id = p_org_id;
  if not found then
    return false;
  end if;

  select count(*), count(distinct item.value #>> '{}')
    into v_expected, v_distinct
  from jsonb_array_elements(p_turns) turn
  cross join lateral jsonb_array_elements(coalesce(turn.value->'pictures', '[]'::jsonb)) item;
  if v_expected <> v_distinct then
    return false;
  end if;

  for v_id, v_mid in
    select (item.value #>> '{}')::uuid, turn.value->>'mid'
    from jsonb_array_elements(p_turns) turn
    cross join lateral jsonb_array_elements(coalesce(turn.value->'pictures', '[]'::jsonb)) item
  loop
    perform 1
    from public.cloud_chat_pictures picture
    where picture.id = v_id
      and picture.org_id = p_org_id
      and picture.project_id = v_project
      and picture.author_id = p_author_id
      and (picture.chat_id is null or (picture.chat_id = p_chat_id and picture.mid = v_mid))
    for update;
    if not found then
      return false;
    end if;
    v_bound := v_bound + 1;
  end loop;
  if v_bound <> v_expected then
    return false;
  end if;

  if v_chat_id is null then
    insert into public.cloud_chats (id, org_id, project_id, created_by, agent_name, machine_chat, created_at, updated_at)
    values (p_chat_id, p_org_id, v_project, p_author_id, p_agent_name, p_machine_chat, p_now, p_now);
  else
    update public.cloud_chats
    set agent_name = p_agent_name,
        machine_chat = p_machine_chat,
        updated_at = p_now
    where id = p_chat_id;
  end if;

  insert into public.cloud_chat_turns (chat_id, org_id, mid, role, author_id, sealed)
  select p_chat_id, p_org_id, turn.value->>'mid', turn.value->>'role', p_author_id, turn.value->>'sealed'
  from jsonb_array_elements(p_turns) turn
  on conflict (chat_id, mid, role) do nothing;

  update public.cloud_chat_pictures picture
  set chat_id = p_chat_id,
      mid = wanted.mid,
      position = wanted.position,
      used_at = coalesce(picture.used_at, p_now)
  from (
    select (item.value #>> '{}')::uuid as id,
           turn.value->>'mid' as mid,
           (item.ordinality - 1)::integer as position
    from jsonb_array_elements(p_turns) turn
    cross join lateral jsonb_array_elements(coalesce(turn.value->'pictures', '[]'::jsonb)) with ordinality item
  ) wanted
  where picture.id = wanted.id
    and picture.chat_id is null;

  return true;
end;
$$;

revoke all on function public.cloud_chat_save(uuid, uuid, uuid, uuid, text, text, timestamptz, jsonb) from public, anon, authenticated;
grant execute on function public.cloud_chat_save(uuid, uuid, uuid, uuid, text, text, timestamptz, jsonb) to service_role;

create or replace function public.cloud_chat_append(
  p_chat_id uuid,
  p_org_id uuid,
  p_author_id uuid,
  p_now timestamptz,
  p_turns jsonb
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_project uuid;
  v_agent text;
  v_machine text;
  v_author uuid;
begin
  select chat.project_id, chat.agent_name, chat.machine_chat, chat.created_by
    into v_project, v_agent, v_machine, v_author
  from public.cloud_chats chat
  where chat.id = p_chat_id and chat.org_id = p_org_id
  for update;
  if v_project is null or v_author is distinct from p_author_id then
    return false;
  end if;

  return public.cloud_chat_save(p_chat_id, p_org_id, v_project, p_author_id, v_agent, v_machine, p_now, p_turns);
end;
$$;

revoke all on function public.cloud_chat_append(uuid, uuid, uuid, timestamptz, jsonb) from public, anon, authenticated;
grant execute on function public.cloud_chat_append(uuid, uuid, uuid, timestamptz, jsonb) to service_role;

commit;
