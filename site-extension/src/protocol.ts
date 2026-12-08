import type { Edit } from '@feega/site-text/apply';
import type { Source } from '@feega/site-text/match';

export enum Ask {
  Sources = 'sources',
  Commit = 'commit'
}

export type Request = { ask: Ask.Sources } | { ask: Ask.Commit; edits: Edit[] };

export type SourcesReply = { ok: true; head: string; files: Source[] } | { ok: false; error: string };

export type CommitReply = { ok: true; sha: string; changed: string[] } | { ok: false; error: string };

export const SOURCES_PATH = '/api/v1/site-edit/sources';
export const COMMIT_PATH = '/api/v1/site-edit/commit';
