import type { Edit } from '@feega/site-text/apply';
import type { Source } from '@feega/site-text/match';

export enum Ask {
  Sources = 'sources',
  Commit = 'commit',
  SignIn = 'sign-in',
  SignOut = 'sign-out',
  Account = 'account',
  Pairing = 'pairing',
  Pair = 'pair'
}

export type Request =
  | { ask: Ask.Sources }
  | { ask: Ask.Commit; edits: Edit[] }
  | { ask: Ask.SignIn }
  | { ask: Ask.SignOut }
  | { ask: Ask.Account }
  | { ask: Ask.Pairing; origin: string }
  | { ask: Ask.Pair; origin: string; repo: string; branch: string };

export type SourcesReply = { ok: true; head: string; files: Source[] } | { ok: false; error: string };

export type CommitReply = { ok: true; sha: string; changed: string[] } | { ok: false; error: string };

export type AccountReply = { ok: true; email: string | null };

export type PairingReply = { ok: true; pairing: { repo: string; branch: string } | null } | { ok: false; error: string };

export const SOURCES_PATH = '/api/v1/site-edit/sources';
export const COMMIT_PATH = '/api/v1/site-edit/commit';
export const PAIRINGS_PATH = '/api/v1/site-edit/pairings';
