import type { SupabaseClient } from '@supabase/supabase-js';

const NAME = 'Chats without a project';
const UNIQUE_VIOLATION = '23505';

type Input = { orgId: string; userId: string };

async function personalOf(db: SupabaseClient, { orgId, userId }: Input): Promise<string | null> {
  const { data, error } = await db.from('team_projects').select('id').eq('org_id', orgId).eq('personal_of', userId).maybeSingle();
  if (error) {
    throw new Error(`personal space: ${error.message}`);
  }

  return (data as { id: string } | null)?.id ?? null;
}

export async function openPersonal(db: SupabaseClient, input: Input, now: Date): Promise<string> {
  const existing = await personalOf(db, input);
  if (existing) {
    return existing;
  }

  const { orgId, userId } = input;
  const created = await db
    .from('team_projects')
    .insert({ org_id: orgId, name: NAME, repo: null, created_by: userId, personal_of: userId, last_opened_at: now.toISOString() })
    .select('id')
    .single();
  if (created.data) {
    return created.data.id as string;
  }

  const raced = created.error?.code === UNIQUE_VIOLATION ? await personalOf(db, input) : null;
  if (!raced) {
    throw new Error(`personal space: ${created.error?.message ?? 'not created'}`);
  }

  return raced;
}
