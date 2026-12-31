import type { SupabaseClient } from '@supabase/supabase-js';
import type { Who } from './store';

const UNIQUE_VIOLATION = '23505';
const MAX_ATTEMPTS = 100;

function nextName(base: string, attempt: number): string {
  return attempt === 1 ? base : `${base} ${attempt}`;
}

export async function createOwnProject(db: SupabaseClient, orgId: string, who: Who, name: string, now: Date): Promise<string> {
  const stamp = now.toISOString();

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const candidate = nextName(name, attempt);
    const created = await db
      .from('team_projects')
      .insert({ org_id: orgId, name: candidate, repo: null, created_by: who.id, last_opened_at: stamp })
      .select('id')
      .single();

    if (created.data) {
      return created.data.id as string;
    }
    if (created.error?.code !== UNIQUE_VIOLATION) {
      throw new Error(`projects: ${created.error?.message ?? 'project not created'}`);
    }
  }

  throw new Error('projects: could not pick a free project name');
}
