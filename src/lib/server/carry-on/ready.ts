import type { SupabaseClient } from '@supabase/supabase-js';

export async function markReady(db: SupabaseClient, projectId: string, now: Date = new Date()): Promise<void> {
  try {
    await db.from('team_projects').update({ carry_ready_at: now.toISOString() }).eq('id', projectId);
  } catch {
    return;
  }
}
