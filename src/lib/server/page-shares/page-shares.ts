import { createHash, randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export const TITLE_MAX = 120;
export const HTML_MAX_BYTES = 1_000_000;
export const ACTIVE_MAX = 100;

export const PAGE_SHARE_CSP = "sandbox allow-popups allow-popups-to-escape-sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'";

const TOKEN_BYTES = 32;
const TABLE = 'page_shares';

export enum Refusal {
  Title = 'invalid_title',
  Html = 'invalid_html',
  TooLarge = 'page_too_large',
  TooMany = 'too_many_links'
}

export type ShareInput = { orgId: string; userId: string; title: string; html: string };

export type Created = { id: string; token: string } | { refused: Refusal };

export const newToken = (): string => randomBytes(TOKEN_BYTES).toString('base64url');

export const hashOf = (token: string): string => createHash('sha256').update(token).digest('hex');

function refusalOf({ title, html }: Pick<ShareInput, 'title' | 'html'>): Refusal | null {
  if (!title.trim() || title.trim().length > TITLE_MAX) {
    return Refusal.Title;
  }
  if (!html) {
    return Refusal.Html;
  }

  return Buffer.byteLength(html) > HTML_MAX_BYTES ? Refusal.TooLarge : null;
}

export async function createShare(db: SupabaseClient, input: ShareInput): Promise<Created> {
  const refused = refusalOf(input);
  if (refused) {
    return { refused };
  }

  const { data: open } = await db.from(TABLE).select('id').eq('owner_user_id', input.userId).is('revoked_at', null);
  if ((open ?? []).length >= ACTIVE_MAX) {
    return { refused: Refusal.TooMany };
  }

  const token = newToken();
  const { data, error } = await db
    .from(TABLE)
    .insert({ org_id: input.orgId, owner_user_id: input.userId, token_hash: hashOf(token), title: input.title.trim(), html: input.html })
    .select('id')
    .single();
  if (error || !data) {
    throw new Error(`page share: ${error?.message ?? 'not saved'}`);
  }

  return { id: (data as { id: string }).id, token };
}

export async function revokeShare(db: SupabaseClient, id: string, userId: string): Promise<boolean> {
  const { data } = await db.from(TABLE).update({ revoked_at: new Date().toISOString() }).eq('id', id).eq('owner_user_id', userId).is('revoked_at', null).select('id');

  return (data ?? []).length > 0;
}

export async function publicShare(db: SupabaseClient, token: string): Promise<{ title: string; html: string } | null> {
  const { data } = await db.from(TABLE).select('title, html').eq('token_hash', hashOf(token)).is('revoked_at', null).maybeSingle();

  return data ? { title: (data as { title: string }).title, html: (data as { html: string }).html } : null;
}
