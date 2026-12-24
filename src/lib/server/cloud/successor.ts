import type { SupabaseClient } from '@supabase/supabase-js';
import { isEnded } from '$lib/cloud/links';
import type { FirstAnswering } from './hosted';
import { sessionById } from './sessions';

type Candidate = { id: string; status: 'live' | 'closed'; closed_at: string | null; expires_at: string; started_at: string };

type Owned = { team_project_id?: string | null };

export async function successorOf(db: SupabaseClient, sid: string, now: Date, answering: FirstAnswering): Promise<string | null> {
  const session = await sessionById(db, sid);
  const project = (session as Owned | null)?.team_project_id;
  if (!session || !project || !isEnded(session, now)) {
    return null;
  }

  const { data } = await db.from('share_sessions').select('id, status, closed_at, expires_at, started_at').eq('team_project_id', project).eq('status', 'live');
  const live = ((data ?? []) as Candidate[]).filter((candidate) => candidate.id !== sid && !isEnded(candidate, now));

  return answering(live.sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at)).map((candidate) => candidate.id));
}

export async function cloudProjectOf(db: SupabaseClient, sid: string): Promise<string | null> {
  const session = await sessionById(db, sid);

  return (session as Owned | null)?.team_project_id ?? null;
}
