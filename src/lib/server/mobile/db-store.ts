import type { SupabaseClient } from '@supabase/supabase-js';
import type { CodeRow, CodeStore } from './session-code';

const TABLE = 'mobile_session_codes';
const TAKE = 'take_mobile_session_code';

type Taken = { target: string; user_id: string; org_id: string; expires_at: string };

function failure(error: { message: string }): Error {
  return new Error(`mobile session: ${error.message}`);
}

export const dbStore = (db: Pick<SupabaseClient, 'from' | 'rpc'>): CodeStore => ({
  async put({ hash, userId, orgId, target, expiresAtMs }: CodeRow) {
    const { error } = await db.from(TABLE).insert({ code_hash: hash, user_id: userId, org_id: orgId, target, expires_at: new Date(expiresAtMs).toISOString() });
    if (error) {
      throw failure(error);
    }
  },

  async take(hash) {
    const { data, error } = await db.rpc(TAKE, { p_hash: hash });
    if (error) {
      throw failure(error);
    }

    const row = (data as Taken[] | null)?.[0];

    return row ? { hash, userId: row.user_id, orgId: row.org_id, target: row.target, expiresAtMs: Date.parse(row.expires_at), used: true } : null;
  }
});
