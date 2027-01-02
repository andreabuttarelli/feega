begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

drop function if exists public.cloud_chat_list(uuid, integer);

create index if not exists cloud_chats_project_author_updated_idx
  on public.cloud_chats (project_id, created_by, updated_at desc);

create or replace function public.cloud_chat_list(p_project uuid, p_author uuid, p_limit integer)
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
  where chat.project_id = p_project and chat.created_by = p_author
  order by chat.updated_at desc
  limit p_limit;
$$;

revoke all on function public.cloud_chat_list(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.cloud_chat_list(uuid, uuid, integer) to service_role;

commit;
