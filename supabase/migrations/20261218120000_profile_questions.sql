begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.profiles drop constraint if exists profiles_work_role_check;

alter table public.profiles add constraint profiles_work_role_check
  check (work_role is null or work_role in ('developer', 'designer', 'marketing', 'product', 'founder', 'other'));

alter table public.profiles
  add column if not exists work_setting text check (work_setting is null or work_setting in ('freelance', 'agency', 'startup', 'company', 'personal')),
  add column if not exists team_size text check (team_size is null or team_size in ('1-10', '11-50', '51-200', '200+')),
  add column if not exists found_via text check (found_via is null or found_via in ('search', 'ai', 'social', 'friend', 'newsletter', 'other'));

grant update (work_setting, team_size, found_via) on public.profiles to authenticated;

update public.profiles
set work_setting = case audience when 'me' then 'personal' when 'clients' then 'freelance' else audience end
where work_setting is null and audience is not null;

commit;
