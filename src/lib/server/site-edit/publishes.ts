import type { SupabaseClient } from '@supabase/supabase-js';
import type { SiteHub } from './repo-port';
import type { Site } from './sites';

export type PublishWho = { userId: string | null; name: string };

type Scope = Site & { orgId: string };

export type Taped = { sha: string; parent: string; paths: string[]; message: string };

export type PublishView = { id: string; commitSha: string; parentSha: string; paths: string[]; message: string; by: string; at: string };

export enum Undo {
  Done = 'done',
  Changed = 'changed',
  Gone = 'gone'
}

export type UndoResult = { outcome: Undo.Done; sha: string } | { outcome: Undo.Changed; paths: string[] } | { outcome: Undo.Gone };

type Row = { id: string; commit_sha: string; parent_sha: string; paths: string[]; message: string; published_by_name: string; created_at: string };

const TABLE = 'site_publishes';
const COLUMNS = 'id, commit_sha, parent_sha, paths, message, published_by_name, created_at';
const MAX_LISTED = 10;
const UNDO_PREFIX = 'Undo';

const failed = (what: string, message: string) => new Error(`publishes ${what}: ${message}`);

const viewOf = (row: Row): PublishView => ({ id: row.id, commitSha: row.commit_sha, parentSha: row.parent_sha, paths: row.paths, message: row.message, by: row.published_by_name, at: row.created_at });

export function taping(hub: SiteHub, seen: Taped[]): SiteHub {
  return {
    ...hub,
    commitFiles: async (args) => {
      const sha = await hub.commitFiles(args);
      seen.push({ sha, parent: args.parent, paths: Object.keys(args.files), message: args.message });

      return sha;
    }
  };
}

export async function recordPublish(db: SupabaseClient, scope: Scope, who: PublishWho, taped: Taped): Promise<void> {
  const { error } = await db.from(TABLE).insert({ org_id: scope.orgId, origin: scope.origin, commit_sha: taped.sha, parent_sha: taped.parent, paths: taped.paths, message: taped.message, published_by: who.userId, published_by_name: who.name });
  if (error) {
    throw failed('record', error.message);
  }
}

export async function publishesOf(db: SupabaseClient, scope: Scope): Promise<PublishView[]> {
  const { data, error } = await db.from(TABLE).select(COLUMNS).eq('org_id', scope.orgId).eq('origin', scope.origin).is('undone_at', null).order('created_at', { ascending: false }).limit(MAX_LISTED);
  if (error) {
    throw failed('list', error.message);
  }

  return ((data ?? []) as Row[]).map(viewOf);
}

async function oneOf(db: SupabaseClient, scope: Scope, id: string): Promise<Row | null> {
  const { data, error } = await db.from(TABLE).select(COLUMNS).eq('id', id).eq('org_id', scope.orgId).eq('origin', scope.origin).is('undone_at', null).maybeSingle();
  if (error) {
    throw failed('read', error.message);
  }

  return data as Row | null;
}

const shaMap = (tree: { path: string; sha: string }[]) => new Map(tree.map((entry) => [entry.path, entry.sha]));

export async function undoPublish(db: SupabaseClient, hub: SiteHub, scope: Scope, id: string, who: PublishWho): Promise<UndoResult> {
  const row = await oneOf(db, scope, id);
  if (!row) {
    return { outcome: Undo.Gone };
  }

  const { repo, branch } = scope;
  const head = await hub.headOf(repo, branch);
  const [published, now, before] = (await Promise.all([row.commit_sha, head, row.parent_sha].map((ref) => hub.treeAt(repo, ref)))).map(shaMap);
  const changed = row.paths.filter((path) => published.get(path) !== now.get(path));
  if (changed.length > 0) {
    return { outcome: Undo.Changed, paths: changed };
  }

  const restored = await Promise.all(row.paths.map(async (path) => [path, before.has(path) ? await hub.blobText(repo, before.get(path)!) : null] as const));
  const sha = await hub.commitFiles({ repo, branch, parent: head, files: Object.fromEntries(restored), message: `${UNDO_PREFIX}: ${row.message}` });
  const { error } = await db.from(TABLE).update({ undone_at: new Date().toISOString(), undone_by: who.userId }).eq('id', id);
  if (error) {
    throw failed('mark', error.message);
  }

  return { outcome: Undo.Done, sha };
}
