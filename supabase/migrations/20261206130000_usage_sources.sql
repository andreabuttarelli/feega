begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.usage_events add column if not exists host text;

insert into public.usage_event_kinds (event) values ('mcp_session') on conflict (event) do nothing;

commit;
