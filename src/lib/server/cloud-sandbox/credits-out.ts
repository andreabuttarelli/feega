import type { SupabaseClient } from '@supabase/supabase-js';
import { CREDITS_GRACE_MS } from './limits';

async function waitingSince(client: SupabaseClient, orgId: string): Promise<number[]> {
  try {
    const { data, error } = await client.from('cloud_sandboxes').select('credits_out_at').eq('org_id', orgId).is('stopped_at', null).not('credits_out_at', 'is', null);

    return error || !data ? [] : data.map((row) => Date.parse((row as { credits_out_at: string }).credits_out_at));
  } catch (e) {
    console.error('[billing] machines waiting for credits unreadable', orgId, e);

    return [];
  }
}

export async function machinesStopAt(client: SupabaseClient, orgId: string): Promise<string | null> {
  const since = await waitingSince(client, orgId);
  if (!since.length) {
    return null;
  }

  return new Date(Math.min(...since) + CREDITS_GRACE_MS).toISOString();
}
