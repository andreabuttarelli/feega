import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { Queued, type HookRow, type HookStore } from './hook-handler';

const HOOK_DB_PATH = 'src/lib/server/routines/hook-db.ts';
const UNIQUE_VIOLATION = '23505';

export function hookDb(): SupabaseClient {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(HOOK_DB_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${HOOK_DB_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as SupabaseClient;
}

type HookColumns = { hook_id: string; host_id: string; org_id: string; routine_id: string };

export const hookRowOf = (row: HookColumns): HookRow => ({ hookId: row.hook_id, hostId: row.host_id, orgId: row.org_id, routineId: row.routine_id });

export const hookStoreOf = (db: SupabaseClient): HookStore => ({
  async hookOf(hookId) {
    const { data, error } = await db.from('routine_hooks').select('*').eq('hook_id', hookId).maybeSingle();
    if (error) {
      throw new Error(`routine hooks: ${error.message}`);
    }

    return data ? hookRowOf(data as HookColumns) : null;
  },

  async queue(event) {
    const { error } = await db.from('routine_events').insert({ org_id: event.orgId, host_id: event.hostId, hook_id: event.hookId, routine_id: event.routineId, kind: event.kind, event: event.event, action: event.action, payload: event.payload, dedupe_key: event.dedupe, received_at: new Date().toISOString() });
    if (error?.code === UNIQUE_VIOLATION) {
      return Queued.Replayed;
    }
    if (error) {
      throw new Error(`routine events: ${error.message}`);
    }

    return Queued.Queued;
  }
});
