begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.team_projects
  add column if not exists picture_kind text check (picture_kind in ('page', 'board')),
  add column if not exists picture_at timestamptz,
  add column if not exists picture_hash text check (char_length(picture_hash) <= 64),
  add column if not exists picture_off boolean not null default false;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-pictures', 'project-pictures', false, 153600, array['image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.auth_picture_writer_org_ids() returns setof uuid
language sql stable security definer
set search_path = public
as $$
  select org_id from public.orgs_members where user_id = auth.uid() and role in ('owner', 'admin', 'developer')
$$;

revoke execute on function public.auth_picture_writer_org_ids() from public, anon;
grant execute on function public.auth_picture_writer_org_ids() to authenticated;

drop policy if exists project_pictures_read on storage.objects;
create policy project_pictures_read on storage.objects for select to authenticated
  using (
    bucket_id = 'project-pictures'
    and (storage.foldername(name))[1] in (select org::text from public.auth_org_ids() org)
  );

drop policy if exists project_pictures_insert on storage.objects;
create policy project_pictures_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'project-pictures'
    and (storage.foldername(name))[1] in (select org::text from public.auth_picture_writer_org_ids() org)
  );

drop policy if exists project_pictures_update on storage.objects;
create policy project_pictures_update on storage.objects for update to authenticated
  using (
    bucket_id = 'project-pictures'
    and (storage.foldername(name))[1] in (select org::text from public.auth_picture_writer_org_ids() org)
  );

create or replace function public.team_projects_drop_picture() returns trigger
language plpgsql
security definer
set search_path = public, storage
as $$
begin
  delete from storage.objects
  where bucket_id = 'project-pictures'
    and name like old.org_id::text || '/' || old.id::text || '.%';
  return old;
end $$;

revoke execute on function public.team_projects_drop_picture() from public, anon, authenticated;

drop trigger if exists team_projects_drop_picture on public.team_projects;
create trigger team_projects_drop_picture
  after delete on public.team_projects
  for each row execute function public.team_projects_drop_picture();

commit;
