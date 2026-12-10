begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

drop policy if exists share_members_join on public.share_members;
create policy share_members_join on public.share_members for insert
  with check (
    org_id in (select public.auth_org_ids())
    and (
      (user_id = auth.uid() and role = (select s.visitor_role from public.share_sessions s where s.id = share_members.session_id and s.org_id = share_members.org_id))
      or exists (select 1 from public.share_sessions s where s.id = share_members.session_id and s.org_id = share_members.org_id and s.host_user_id = auth.uid())
    )
  );

drop policy if exists share_revisions_insert on public.share_revisions;
create policy share_revisions_insert on public.share_revisions for insert
  with check (
    org_id in (select public.auth_editor_org_ids())
    and author_id = auth.uid()
    and exists (select 1 from public.share_sessions s where s.id = share_revisions.session_id and s.org_id = share_revisions.org_id and s.host_user_id = auth.uid())
  );

drop policy if exists share_comments_insert on public.share_comments;
create policy share_comments_insert on public.share_comments for insert
  with check (
    org_id in (select public.auth_org_ids())
    and author_id = auth.uid()
    and exists (select 1 from public.share_sessions s where s.id = share_comments.session_id and s.org_id = share_comments.org_id)
    and not exists (select 1 from public.share_members m where m.session_id = share_comments.session_id and m.user_id = auth.uid() and m.removed_at is not null)
  );

drop policy if exists share_comments_update on public.share_comments;
create policy share_comments_update on public.share_comments for update
  using (org_id in (select public.auth_org_ids()) and author_id = auth.uid())
  with check (org_id in (select public.auth_org_ids()) and author_id = auth.uid());

drop policy if exists share_verdicts_insert on public.share_verdicts;
create policy share_verdicts_insert on public.share_verdicts for insert
  with check (
    org_id in (select public.auth_org_ids())
    and reviewer_id = auth.uid()
    and exists (select 1 from public.share_sessions s where s.id = share_verdicts.session_id and s.org_id = share_verdicts.org_id)
    and exists (select 1 from public.share_revisions r where r.id = share_verdicts.revision_id and r.session_id = share_verdicts.session_id and r.org_id = share_verdicts.org_id)
    and not exists (select 1 from public.share_members m where m.session_id = share_verdicts.session_id and m.user_id = auth.uid() and m.removed_at is not null)
  );

create or replace function public.share_sessions_lock_terms() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.id is distinct from old.id
    or new.org_id is distinct from old.org_id
    or new.project_id is distinct from old.project_id
    or new.host_user_id is distinct from old.host_user_id
    or new.project_name is distinct from old.project_name
    or new.visitor_role is distinct from old.visitor_role
    or new.visibility is distinct from old.visibility
    or new.started_at is distinct from old.started_at
    or new.expires_at is distinct from old.expires_at then
    raise exception 'the terms of a share session cannot change' using errcode = '42501';
  end if;
  if old.status = 'closed' and new.status = 'live' then
    raise exception 'a closed share session cannot reopen' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists share_sessions_lock_terms on public.share_sessions;
create trigger share_sessions_lock_terms
  before update on public.share_sessions
  for each row execute function public.share_sessions_lock_terms();

create or replace function public.share_comments_lock_identity() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.author_id is distinct from old.author_id
    or new.session_id is distinct from old.session_id
    or new.org_id is distinct from old.org_id then
    raise exception 'the author and session of a comment cannot change' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists share_comments_lock_identity on public.share_comments;
create trigger share_comments_lock_identity
  before update on public.share_comments
  for each row execute function public.share_comments_lock_identity();

commit;
