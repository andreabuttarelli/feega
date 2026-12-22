import type { SupabaseClient } from '@supabase/supabase-js';
import { isMissingTable } from '$lib/server/db/missing-table';
import type { Autosave, SavedStore, SavedWork } from './autosave';
import type { Held } from './secrets';

const TABLE = 'cloud_saved_work';

type Row = { org_id: string; base_sha: string; autosave_ref: string; last_sha: string | null; state: Autosave; held: Held[]; last_error: string | null; visible_branch: string | null; visible_sha: string | null; pull_url: string | null; archive_path: string | null; archive_expires_at: string | null; alerted_at: string | null };

const fromRow = (row: Row): SavedWork => ({ orgId: row.org_id, baseSha: row.base_sha, ref: row.autosave_ref, lastSha: row.last_sha, autosave: row.state, held: row.held, lastError: row.last_error, visible: row.visible_branch && row.visible_sha ? { branch: row.visible_branch, sha: row.visible_sha, pullUrl: row.pull_url } : null, copy: row.archive_path && row.archive_expires_at ? { path: row.archive_path, expiresAtMs: Date.parse(row.archive_expires_at) } : null, alertedAtMs: row.alerted_at ? Date.parse(row.alerted_at) : null });

export function supabaseSaved(supabase: SupabaseClient): SavedStore {
  return {
    get: async (projectId) => {
      const { data, error } = await supabase.from(TABLE).select('org_id, base_sha, autosave_ref, last_sha, state, held, last_error, visible_branch, visible_sha, pull_url, archive_path, archive_expires_at, alerted_at').eq('project_id', projectId).maybeSingle();
      if (error && !isMissingTable(error)) {
        throw new Error(`saved work not read: ${error.code}`);
      }

      return data ? fromRow(data as Row) : null;
    },
    put: async (projectId, saved) => {
      const row = {
        project_id: projectId,
        org_id: saved.orgId,
        base_sha: saved.baseSha,
        autosave_ref: saved.ref,
        last_sha: saved.lastSha,
        state: saved.autosave,
        held: saved.held,
        last_error: saved.lastError,
        visible_branch: saved.visible?.branch ?? null,
        visible_sha: saved.visible?.sha ?? null,
        pull_url: saved.visible?.pullUrl ?? null,
        archive_path: saved.copy?.path ?? null,
        archive_expires_at: saved.copy ? new Date(saved.copy.expiresAtMs).toISOString() : null,
        alerted_at: saved.alertedAtMs ? new Date(saved.alertedAtMs).toISOString() : null,
        saved_at: saved.lastSha ? new Date(saved.autosave.savedAtMs).toISOString() : null,
        updated_at: new Date().toISOString()
      };
      const { error } = await supabase.from(TABLE).upsert(row, { onConflict: 'project_id' });
      if (error && !isMissingTable(error)) {
        throw new Error(`saved work not kept: ${error.code}`);
      }
    }
  };
}
