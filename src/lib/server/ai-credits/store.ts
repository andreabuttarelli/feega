import type { SupabaseClient } from '@supabase/supabase-js';
import type { KeyStore } from './ports';

enum Fn {
  Save = 'org_ai_key_save',
  Find = 'org_ai_key_find'
}

export function dbKeyStore(db: SupabaseClient): KeyStore {
  return {
    async find(orgId) {
      const { data, error } = await db.rpc(Fn.Find, { p_org: orgId });
      if (error) {
        throw new Error('ai key: find failed');
      }

      const [row] = (data ?? []) as { key_hash: string; key: string }[];

      return row ? { hash: row.key_hash, key: row.key } : null;
    },
    async save(orgId, stored) {
      const { error } = await db.rpc(Fn.Save, { p_org: orgId, p_hash: stored.hash, p_key: stored.key });
      if (error) {
        throw new Error('ai key: save failed');
      }
    }
  };
}
