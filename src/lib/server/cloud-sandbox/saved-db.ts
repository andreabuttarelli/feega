import type { SupabaseClient } from '@supabase/supabase-js';
import { isMissingTable } from '$lib/server/db/missing-table';
import type { Autosave, SavedStore, SavedWork } from './autosave';
import type { Clash } from './clash';
import type { Held } from '../../../../packages/carry-on/src/secrets';
import type { WipPlace } from './visibility';

const TABLE = 'cloud_saved_work';

type Row = { org_id: string; base_sha: string; autosave_ref: string; last_sha: string | null; state: Autosave & { clashes?: Clash[]; wip?: WipPlace | null; aside?: SavedWork['aside']; fewMeantAt?: string | null }; held: Held[]; last_error: string | null; visible_branch: string | null; visible_sha: string | null; pull_url: string | null; archive_path: string | null; archive_expires_at: string | null; alerted_at: string | null; archive_downloaded_at: string | null; archive_mailed_at: string | null; archive_warned_at: string | null };

const msOf = (iso: string | null): number | null => (iso ? Date.parse(iso) : null);
const isoOf = (ms: number | null | undefined): string | null => (ms ? new Date(ms).toISOString() : null);

const COLUMNS = 'org_id, base_sha, autosave_ref, last_sha, state, held, last_error, visible_branch, visible_sha, pull_url, archive_path, archive_expires_at, archive_downloaded_at, archive_mailed_at, archive_warned_at, alerted_at';

const fromRow = ({ state: { clashes = [], wip = null, aside = null, fewMeantAt = null, ...autosave }, ...row }: Row): SavedWork => ({ ...(wip && { wip }), ...(aside && { aside }), ...(fewMeantAt && { fewMeantAt }), orgId: row.org_id, baseSha: row.base_sha, ref: row.autosave_ref, lastSha: row.last_sha, autosave, clashes, held: row.held, lastError: row.last_error, visible: row.visible_branch && row.visible_sha ? { branch: row.visible_branch, sha: row.visible_sha, pullUrl: row.pull_url } : null, copy: row.archive_path && row.archive_expires_at ? { path: row.archive_path, expiresAtMs: Date.parse(row.archive_expires_at), downloadedAtMs: msOf(row.archive_downloaded_at), mailedAtMs: msOf(row.archive_mailed_at), warnedAtMs: msOf(row.archive_warned_at) } : null, alertedAtMs: row.alerted_at ? Date.parse(row.alerted_at) : null });

export function supabaseSaved(supabase: SupabaseClient): SavedStore {
  return {
    get: async (projectId) => {
      const { data, error } = await supabase.from(TABLE).select(COLUMNS).eq('project_id', projectId).maybeSingle();
      if (error && !isMissingTable(error)) {
        throw new Error(`saved work not read: ${error.code}`);
      }

      return data ? fromRow(data as Row) : null;
    },
    list: async () => {
      const { data, error } = await supabase.from(TABLE).select(`project_id, ${COLUMNS}`);
      if (error) {
        if (isMissingTable(error)) {
          return [];
        }
        throw new Error(`saved work not listed: ${error.code}`);
      }

      const rows = (data ?? []) as (Row & { project_id: string })[];
      const { data: projects } = await supabase.from('team_projects').select('id, repo').in('id', rows.map((row) => row.project_id));
      const repoOf = new Map(((projects ?? []) as { id: string; repo: string | null }[]).map((project) => [project.id, project.repo]));

      return rows.flatMap((row) => {
        const repo = repoOf.get(row.project_id);

        return repo ? [{ projectId: row.project_id, repo, saved: fromRow(row) }] : [];
      });
    },
    put: async (projectId, saved) => {
      const row = {
        project_id: projectId,
        org_id: saved.orgId,
        base_sha: saved.baseSha,
        autosave_ref: saved.ref,
        last_sha: saved.lastSha,
        state: { ...saved.autosave, clashes: saved.clashes ?? [], wip: saved.wip ?? null, ...(saved.aside && { aside: saved.aside }), ...(saved.fewMeantAt && { fewMeantAt: saved.fewMeantAt }) },
        held: saved.held,
        last_error: saved.lastError,
        visible_branch: saved.visible?.branch ?? null,
        visible_sha: saved.visible?.sha ?? null,
        pull_url: saved.visible?.pullUrl ?? null,
        archive_path: saved.copy?.path ?? null,
        archive_expires_at: saved.copy ? new Date(saved.copy.expiresAtMs).toISOString() : null,
        archive_downloaded_at: isoOf(saved.copy?.downloadedAtMs),
        archive_mailed_at: isoOf(saved.copy?.mailedAtMs),
        archive_warned_at: isoOf(saved.copy?.warnedAtMs),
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
