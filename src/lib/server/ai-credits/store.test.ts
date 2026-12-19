import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { dbKeyStore } from './store';

type Call = { fn: string; args: Record<string, unknown> };

function stubDb(answer: { data: unknown; error: { message: string } | null }) {
  const calls: Call[] = [];
  const db = { rpc: async (fn: string, args: Record<string, unknown>) => (calls.push({ fn, args }), answer) } as unknown as SupabaseClient;

  return { db, calls };
}

describe('dbKeyStore', () => {
  it('finds the hash and the vaulted key of an org', async () => {
    const { db, calls } = stubDb({ data: [{ key_hash: 'h1', key: 'sk-or-1' }], error: null });

    expect(await dbKeyStore(db).find('org-1')).toEqual({ hash: 'h1', key: 'sk-or-1' });
    expect(calls).toEqual([{ fn: 'org_ai_key_find', args: { p_org: 'org-1' } }]);
  });

  it('finds nothing for an org without a key', async () => {
    const { db } = stubDb({ data: [], error: null });

    expect(await dbKeyStore(db).find('org-1')).toBeNull();
  });

  it('saves through the vault function', async () => {
    const { db, calls } = stubDb({ data: null, error: null });

    await dbKeyStore(db).save('org-1', { hash: 'h1', key: 'sk-or-1' });

    expect(calls).toEqual([{ fn: 'org_ai_key_save', args: { p_org: 'org-1', p_hash: 'h1', p_key: 'sk-or-1' } }]);
  });

  it('fails without leaking the key or the database message', async () => {
    const { db } = stubDb({ data: null, error: { message: 'insert sk-or-1 failed' } });

    const failure = await dbKeyStore(db).save('org-1', { hash: 'h1', key: 'sk-or-1' }).catch((error) => error);

    expect(failure.message).toBe('ai key: save failed');
  });
});
