import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: { OPENROUTER_MANAGEMENT_KEY: 'sk-or-mgmt' } }));
vi.mock('$lib/server/stripe', () => ({ cloudSeatCount: vi.fn() }));

import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { dbRoles } from './wiring';

describe('service role registry', () => {
  it('declares the ai key store', () => {
    const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith('src/lib/server/ai-credits/service-db.ts'));

    expect(use?.tables).toEqual(['org_ai_keys']);
    expect(use?.why).toMatch(/Vault/);
  });
});

describe('dbRoles', () => {
  it('reads the role of the caller in the org and none for a stranger', async () => {
    const rows = [{ org_id: 'o', user_id: 'u', role: 'developer' }];
    const query = (found: unknown) => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: found }) }) }) }) });
    const db = (found: unknown) => ({ from: () => query(found) }) as never;

    expect(await dbRoles(db(rows[0])).roleOf('o', 'u')).toBe('developer');
    expect(await dbRoles(db(null)).roleOf('o', 'x')).toBeNull();
  });
});
