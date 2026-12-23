import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';

const SWEEP_PATH = 'src/lib/server/project-pictures/sweep.ts';
const BUCKET = 'project-pictures';
const LIST_LIMIT = 1000;
const ROOT = '';

export function sweepDb(): SupabaseClient {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(SWEEP_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${SWEEP_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as SupabaseClient;
}

const projectIdOf = (file: string) => file.split('.')[0];

async function sweepOrg(db: SupabaseClient, orgId: string): Promise<number> {
  const listed = await db.storage.from(BUCKET).list(orgId, { limit: LIST_LIMIT });
  const files = (listed.data ?? []).map((entry) => entry.name);
  if (files.length === 0) {
    return 0;
  }

  const alive = await db.from('team_projects').select('id').eq('org_id', orgId).in('id', files.map(projectIdOf));
  const aliveIds = new Set((alive.data ?? []).map((row: { id: string }) => row.id));
  const orphans = files.filter((file) => !aliveIds.has(projectIdOf(file))).map((file) => `${orgId}/${file}`);
  if (orphans.length === 0) {
    return 0;
  }

  await db.storage.from(BUCKET).remove(orphans);

  return orphans.length;
}

export async function sweepOrphanPictures(db: SupabaseClient): Promise<number> {
  const root = await db.storage.from(BUCKET).list(ROOT, { limit: LIST_LIMIT });
  let removed = 0;
  for (const folder of root.data ?? []) {
    removed += await sweepOrg(db, folder.name);
  }

  return removed;
}
