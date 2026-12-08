import type { Edit } from '@feega/site-text/apply';
import type { Field } from '@feega/site-text/fields';
import type { Source } from '@feega/site-text/match';

export enum Ask {
  Sources = 'sources',
  Commit = 'commit',
  SignIn = 'sign-in',
  SignOut = 'sign-out',
  Account = 'account',
  Sites = 'sites',
  Pages = 'pages',
  Fields = 'fields',
  Draft = 'draft',
  Reset = 'reset',
  Rebase = 'rebase',
  Focus = 'focus',
  Pick = 'pick'
}

export type Request =
  | { ask: Ask.Sources; origin: string }
  | { ask: Ask.Commit; origin: string; edits: Edit[] }
  | { ask: Ask.SignIn | Ask.SignOut | Ask.Account | Ask.Sites }
  | { ask: Ask.Pages; origin: string }
  | { ask: Ask.Fields }
  | { ask: Ask.Draft; id: string; text: string }
  | { ask: Ask.Reset; id: string }
  | { ask: Ask.Rebase; id: string; text: string }
  | { ask: Ask.Focus; id: string }
  | { ask: Ask.Pick; id: string };

export type SourcesReply = { ok: true; head: string; files: Source[] } | { ok: false; error: string };

export type CommitReply = { ok: true; sha: string; changed: string[] } | { ok: false; error: string };

export type AccountReply = { ok: true; email: string | null };

export type SiteInfo = { origin: string; slug: string };

export type SitesReply = { ok: true; sites: SiteInfo[] } | { ok: false; error: string };

export type PagesReply = { ok: true; pages: string[] } | { ok: false; error: string };

export type FieldsReply = { ok: true; route: string; fields: Field[] } | { ok: false; error: string };

export const SITES_PATH = '/api/v1/site-edit/sites';
export const SOURCES_PATH = '/api/v1/site-edit/sources';
export const COMMIT_PATH = '/api/v1/site-edit/commit';
export const PAGES_PATH = '/api/v1/site-edit/pages';
