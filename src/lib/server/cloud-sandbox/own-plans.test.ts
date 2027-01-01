import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { OWN_PLANS_OFF, ownPlansOf } from './own-plans';

const SETTING = 'claude,codex,opencode';
const ORG = 'org';
const PERSONAL = 'personal';
const SHARED = 'shared';
const OWNERS: Record<string, string | null> = { [PERSONAL]: 'bruno', [SHARED]: null };

function dbWith(members: number, broken = false): SupabaseClient {
  const from = (table: string) => {
    const asked: Record<string, string> = {};
    const query = {
      select: () => query,
      eq: (column: string, value: string) => ((asked[column] = value), query),
      maybeSingle: async () => (broken ? { data: null, error: { message: 'down' } } : { data: asked.org_id === ORG && asked.id in OWNERS ? { personal_of: OWNERS[asked.id] } : null, error: null }),
      then: (done: (reply: unknown) => unknown) => Promise.resolve({ count: table === 'orgs_members' ? members : 0, error: null }).then(done)
    };

    return query;
  };

  return { from } as unknown as SupabaseClient;
}

const plansIn = (members: number, project: string, org = ORG, broken = false) => ownPlansOf(dbWith(members, broken), SETTING)!(org, project);

describe('who may use their own account in the Cloud', () => {
  it('lets every teammate use it in their own space', async () => {
    expect(await plansIn(3, PERSONAL)).toBe(SETTING);
  });

  it('never offers it where the whole team works on one machine', async () => {
    expect(await plansIn(3, SHARED)).toBe(OWN_PLANS_OFF);
  });

  it('offers it everywhere to a person alone', async () => {
    expect(await plansIn(1, SHARED)).toBe(SETTING);
  });

  it('stays off when the space belongs to another team or cannot be read', async () => {
    expect(await plansIn(3, PERSONAL, 'other')).toBe(OWN_PLANS_OFF);
    expect(await plansIn(3, PERSONAL, ORG, true)).toBe(OWN_PLANS_OFF);
  });
});
