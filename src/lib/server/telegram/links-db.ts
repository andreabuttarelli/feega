import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import type { Link, Links, LinkState } from './links';
import type { TokenRow, TokenStore } from './link-token';

const TELEGRAM_USE_PATH = 'src/lib/server/telegram/links-db.ts';

export function telegramDb(): SupabaseClient {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(TELEGRAM_USE_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${TELEGRAM_USE_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as SupabaseClient;
}

type LinkRow = { org_id: string; user_id: string; telegram_user_id: number; chat_id: number; state: LinkState };

type TokenDbRow = { org_id: string; user_id: string; expires_at: string };

const check = (error: { message: string } | null): void => {
  if (error) {
    throw new Error(`telegram: ${error.message}`);
  }
};

const linkOf = (row: LinkRow): Link => ({ orgId: row.org_id, userId: row.user_id, telegramUserId: row.telegram_user_id, chatId: row.chat_id, state: row.state ?? {} });

export const dbLinks = (db: () => SupabaseClient = telegramDb): Links => ({
  async find(telegramUserId) {
    const { data, error } = await db().from('telegram_links').select('*').eq('telegram_user_id', telegramUserId).maybeSingle();
    check(error);

    return data ? linkOf(data as LinkRow) : null;
  },

  async save(link) {
    const client = db();
    check((await client.from('telegram_links').delete().eq('org_id', link.orgId).eq('user_id', link.userId)).error);
    check((await client.from('telegram_links').upsert({ org_id: link.orgId, user_id: link.userId, telegram_user_id: link.telegramUserId, chat_id: link.chatId, state: link.state }, { onConflict: 'telegram_user_id' })).error);
  },

  async patch(telegramUserId, state) {
    check((await db().from('telegram_links').update({ state }).eq('telegram_user_id', telegramUserId)).error);
  },

  async remove(telegramUserId) {
    check((await db().from('telegram_links').delete().eq('telegram_user_id', telegramUserId)).error);
  },

  async all() {
    const { data, error } = await db().from('telegram_links').select('*');
    check(error);

    return ((data ?? []) as LinkRow[]).map(linkOf);
  }
});

export const dbTokens = (db: () => SupabaseClient = telegramDb): TokenStore => ({
  async put(hash, row) {
    check((await db().from('telegram_link_tokens').delete().lt('expires_at', new Date().toISOString())).error);
    check((await db().from('telegram_link_tokens').insert({ token_hash: hash, org_id: row.orgId, user_id: row.userId, expires_at: new Date(row.expiresAt).toISOString() })).error);
  },

  async take(hash) {
    const { data, error } = await db().from('telegram_link_tokens').delete().eq('token_hash', hash).select('org_id, user_id, expires_at').maybeSingle();
    check(error);
    const row = data as TokenDbRow | null;

    return row ? ({ orgId: row.org_id, userId: row.user_id, expiresAt: Date.parse(row.expires_at) } satisfies TokenRow) : null;
  }
});
