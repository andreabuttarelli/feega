import type { SupabaseClient } from '@supabase/supabase-js';
import type { SavedWork } from '$lib/server/cloud-sandbox/autosave';
import { copyIsNewest } from '$lib/server/cloud-sandbox/copy';
import { supabaseSaved } from '$lib/server/cloud-sandbox/saved-db';

export type CloudNewerState = { newer: boolean; rev: string | null };

const NONE: CloudNewerState = { newer: false, rev: null };

export function cloudNewerOf(saved: SavedWork | null): CloudNewerState {
  if (!saved) {
    return NONE;
  }

  if (copyIsNewest(saved)) {
    return { newer: true, rev: String(saved.autosave.savedAtMs) };
  }

  const isOpen = saved.lastSha !== null && saved.lastSha !== saved.baseSha && saved.lastSha !== saved.visible?.sha;

  return isOpen ? { newer: true, rev: saved.lastSha } : NONE;
}

export const readCloudNewer = async (db: SupabaseClient, projectId: string): Promise<CloudNewerState> => cloudNewerOf(await supabaseSaved(db).get(projectId));
