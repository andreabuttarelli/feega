import type { SupabaseClient } from '@supabase/supabase-js';
import { isFresh } from '$lib/cloud/links';
import { isHidden } from './hidden';

export enum Surface {
  Local = 'local',
  Cloud = 'cloud'
}

export enum BeatOutcome {
  Done = 'done',
  NotFound = 'not_found'
}

export type SeenInput = { name: string; framework: string | null; repo: string | null; branch: string | null };

export type BeatInput = { surface: Surface; device: string | null; edited: boolean };

export type Who = { id: string; name: string };

const UNIQUE_VIOLATION = '23505';
const PRESENCE_KEY = 'project_id,user_id,surface';

function failure(error: { message: string }): Error {
  return new Error(`projects: ${error.message}`);
}

function findOne(db: SupabaseClient, orgId: string, who: Who, input: SeenInput) {
  const base = db.from('team_projects').select('id').eq('org_id', orgId);

  return input.repo ? base.eq('repo', input.repo).maybeSingle() : base.is('repo', null).eq('created_by', who.id).eq('name', input.name).maybeSingle();
}

export async function seenProject(db: SupabaseClient, orgId: string, who: Who, input: SeenInput, now: Date): Promise<string> {
  const opened = { last_opened_at: now.toISOString(), ...(input.branch && { branch: input.branch }), ...(input.framework && { framework: input.framework }) };

  const existing = await findOne(db, orgId, who, input);
  if (existing.data) {
    await db.from('team_projects').update(opened).eq('id', existing.data.id).eq('org_id', orgId);

    return existing.data.id as string;
  }

  const created = await db
    .from('team_projects')
    .insert({ org_id: orgId, name: input.name, repo: input.repo, created_by: who.id, ...opened })
    .select('id')
    .single();
  if (created.data) {
    return created.data.id as string;
  }
  if (created.error?.code !== UNIQUE_VIOLATION) {
    throw failure(created.error ?? { message: 'project not created' });
  }

  const raced = await findOne(db, orgId, who, input);
  if (!raced.data) {
    throw failure({ message: 'project vanished' });
  }

  return raced.data.id as string;
}

export async function beat(db: SupabaseClient, orgId: string, who: Who, projectId: string, input: BeatInput, now: Date): Promise<BeatOutcome> {
  const project = await db.from('team_projects').select('*').eq('id', projectId).eq('org_id', orgId).maybeSingle();
  if (!project.data || isHidden(project.data, who.id)) {
    return BeatOutcome.NotFound;
  }

  const previous = await db.from('project_presence').select('since, last_seen_at').eq('project_id', projectId).eq('user_id', who.id).eq('surface', input.surface).maybeSingle();
  const stamp = now.toISOString();
  const continuing = previous.data && isFresh(previous.data.last_seen_at as string, now);

  const saved = await db.from('project_presence').upsert(
    {
      project_id: projectId,
      org_id: orgId,
      user_id: who.id,
      user_name: who.name,
      surface: input.surface,
      device: input.device,
      since: continuing ? previous.data?.since : stamp,
      last_seen_at: stamp
    },
    { onConflict: PRESENCE_KEY }
  );
  if (saved.error) {
    throw failure(saved.error);
  }

  if (input.edited) {
    await db.from('team_projects').update({ last_edited_at: stamp, last_edited_by: who.id, last_edited_by_name: who.name }).eq('id', projectId).eq('org_id', orgId);
  }

  return BeatOutcome.Done;
}
