import type { SupabaseClient } from '@supabase/supabase-js';
import type { Db } from '$lib/server/db/client';
import type { AddOnRow, AddOnStore } from './addon-subscription';

const ADD_ON_VIEW = 'billing_addon_subscriptions';

const readable = (db: Db) => (db as unknown as SupabaseClient).from(ADD_ON_VIEW).select('*');

export function addOnStore(db: Db): AddOnStore {
  return {
    ofOrg: async (orgId, kind) => {
      const { data, error } = await readable(db).eq('org_id', orgId).eq('kind', kind).maybeSingle();
      if (error) {
        throw new Error(`add-on subscription unreadable for ${orgId}: ${error.message}`);
      }

      return (data as AddOnRow | null) ?? null;
    },
    all: async (kind) => {
      const { data, error } = await readable(db).eq('kind', kind);
      if (error) {
        throw new Error(`add-on subscriptions unreadable: ${error.message}`);
      }

      return (data ?? []) as AddOnRow[];
    }
  };
}
