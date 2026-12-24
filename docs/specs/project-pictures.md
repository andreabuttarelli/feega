# Project pictures

The card shows the last page or board worked on. The look is built. This is the capture and storage plan, not coded.

## When the editor captures
- After a change settles: 600 ms without edits (`SETTLE_MS` in `inspect/src/webview/canvas-capture.ts`), at most once per 5 min per project.
- Page: `liveSnap` of the page last edited, scrolled to top. Board: the board last edited, fitted to its content.
- Uses the existing `capturer` and `bridge.capture`. The editor uploads. The server never opens an app.

## Size and format
- 16:10, 640 x 400 at 2x (1280 x 800), WebP quality 80, under 150 KB. Over that, lower the quality, never the size.
- Page crops from the top, board is centred (`PictureKind`).

## Storage
- Private Supabase Storage bucket `project-pictures`, no public URL.
- One object per project: `<org_id>/<project_id>.webp`, replaced on each capture.
- Read only by members of the org through short signed URLs (10 min). RLS on `storage.objects` uses `auth_org_ids()` on the first path segment.
- The upload goes through an API route that checks the member role and the size. The service role is not used from the editor.

## Controls and deletion
- Off switch per project in the card "..." menu ("Don't show a picture"). Off deletes the object and stops captures.
- Deleting a project deletes its object (same transaction as the row, then a storage delete, retried by the hourly cleanup).
- Deleting the team deletes the whole `<org_id>/` folder.

## Rules for hard cases
- Never wake a Cloud machine: if the machine is asleep, keep the old picture. Capture only from an editor already open.
- Pages behind a login: capture what the editor shows to the signed-in person. If the page redirects to a login screen, discard the shot and keep the old one.

## SQL needed
```sql
alter table public.team_projects
  add column picture_kind text check (picture_kind in ('page', 'board')),
  add column picture_at timestamptz,
  add column picture_off boolean not null default false;
insert into storage.buckets (id, name, public) values ('project-pictures', 'project-pictures', false);

create policy "project pictures read" on storage.objects for select to authenticated
  using (bucket_id = 'project-pictures' and (storage.foldername(name))[1]::uuid in (select public.auth_org_ids()));
```
- Writes and deletes go through the API route only, so no insert or delete policy. `picture_at` is the cache key.
