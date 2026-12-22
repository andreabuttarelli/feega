import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ env: { CRON_SECRET: 'cron' } as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$app/environment', () => ({ dev: false }));

import { fakeDb } from './testing/fake-db';
import { reapHostsHandler } from './host-reaper';

const DAY_MS = 86_400_000;

const call = (secret: string | null) => new Request('https://x.test/reap', { headers: secret ? { authorization: `Bearer ${secret}` } : {} });

beforeEach(() => {
  vi.stubGlobal('fetch', async () => new Response(null, { status: 200 }));
  mocks.env.RELAY_SIGNING_SECRET = 'relay';
});

describe('reapHostsHandler', () => {
  it('turns away a caller without the cron secret', async () => {
    const db = fakeDb({ hosts: [] });

    expect((await reapHostsHandler(call(null), () => db)).status).toBe(401);
    expect((await reapHostsHandler(call('wrong'), () => db)).status).toBe(401);
  });

  it('revokes the hosts unseen for 30 days', async () => {
    const db = fakeDb({
      hosts: [
        { id: 'abcdefghij', org_id: 'o', owner_user_id: 'u', last_seen_at: new Date(Date.now() - 31 * DAY_MS).toISOString(), created_at: new Date(Date.now() - 90 * DAY_MS).toISOString(), revoked_at: null },
        { id: 'bcdefghijk', org_id: 'o', owner_user_id: 'u', last_seen_at: new Date().toISOString(), created_at: new Date(Date.now() - 90 * DAY_MS).toISOString(), revoked_at: null }
      ]
    });

    const response = await reapHostsHandler(call('cron'), () => db);

    expect(await response.json()).toEqual({ revoked: ['abcdefghij'] });
    expect(db.tables.hosts.map((host) => host.revoked_at !== null)).toEqual([true, false]);
  });
});
