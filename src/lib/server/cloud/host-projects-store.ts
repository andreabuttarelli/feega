import type { SupabaseClient } from '@supabase/supabase-js';
import { storedHostProjects, type HostProject } from './host-projects';
import type { HostRow } from './host-registry';

const TABLE = 'host_projects';
const TABLE_NOT_CREATED_YET = new Set(['42P01', 'PGRST205']);

function checked(error: { code?: string; message: string } | null): void {
  if (error && !TABLE_NOT_CREATED_YET.has(error.code ?? '')) {
    throw new Error(`host projects: ${error.message}`);
  }
}

export async function saveHostProjects(db: SupabaseClient, host: Pick<HostRow, 'id' | 'org_id'>, projects: HostProject[], now: Date): Promise<void> {
  const { error } = await db.from(TABLE).upsert({ host_id: host.id, org_id: host.org_id, projects, updated_at: now.toISOString() }, { onConflict: 'host_id' });
  checked(error);
}

export async function readHostProjects(db: SupabaseClient, hostIds: string[]): Promise<Map<string, HostProject[]>> {
  if (hostIds.length === 0) {
    return new Map();
  }

  const { data, error } = await db.from(TABLE).select('host_id, projects').in('host_id', hostIds);
  checked(error);

  return new Map(((data ?? []) as { host_id: string; projects: unknown }[]).map((row) => [row.host_id, storedHostProjects(row.projects)]));
}
