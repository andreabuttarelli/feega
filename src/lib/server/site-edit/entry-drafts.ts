import type { SupabaseClient } from '@supabase/supabase-js';
import type { Site } from './sites';

export enum DraftOp {
  Write = 'write',
  Create = 'create',
  Remove = 'remove'
}

export type EntryDraft = { path: string; op: DraftOp; text: string; by: string; at: string };

export type EntryDraftWho = { userId: string; name: string };

type Scope = Site & { orgId: string };

type Row = { path: string; op: DraftOp; text: string; updated_by_name: string; updated_at: string };

const TABLE = 'site_entry_drafts';
const COLUMNS = 'path, op, text, updated_by_name, updated_at';
const MAX_DRAFTS = 500;

const draftOf = (row: Row): EntryDraft => ({ path: row.path, op: row.op, text: row.text, by: row.updated_by_name, at: row.updated_at });

const failed = (what: string, message: string) => new Error(`entry drafts ${what}: ${message}`);

export async function entryDraftsOf(db: SupabaseClient, scope: Scope): Promise<EntryDraft[]> {
  const { data, error } = await db.from(TABLE).select(COLUMNS).eq('org_id', scope.orgId).eq('origin', scope.origin).order('updated_at', { ascending: false }).limit(MAX_DRAFTS);
  if (error) {
    throw failed('list', error.message);
  }

  return ((data ?? []) as Row[]).map(draftOf);
}

export async function putEntryDraft(db: SupabaseClient, scope: Scope, who: EntryDraftWho, draft: Pick<EntryDraft, 'path' | 'op' | 'text'>): Promise<void> {
  const row = { org_id: scope.orgId, origin: scope.origin, path: draft.path, op: draft.op, text: draft.text, updated_by: who.userId, updated_by_name: who.name, updated_at: new Date().toISOString() };
  const { error } = await db.from(TABLE).upsert(row, { onConflict: 'org_id,origin,path' });
  if (error) {
    throw failed('save', error.message);
  }
}

export async function clearEntryDrafts(db: SupabaseClient, scope: Scope, paths: string[]): Promise<void> {
  for (const path of paths) {
    const { error } = await db.from(TABLE).delete().eq('org_id', scope.orgId).eq('origin', scope.origin).eq('path', path);
    if (error) {
      throw failed('clear', error.message);
    }
  }
}
