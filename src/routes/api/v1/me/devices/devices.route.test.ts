import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ call: null as null | { supabase: unknown; user: { id: string }; orgId: string } }));

const refusal = () => ({ error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) });

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : refusal()),
  authenticate: async () => (mocks.call ? { supabase: mocks.call.supabase, user: mocks.call.user } : refusal())
}));

import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { POST } from './+server';
import { DELETE, PATCH } from './[id]/+server';
import { PUT } from './[id]/viewing/+server';

const TOKEN = 'ExponentPushToken[phone-1]';

const as = (userId: string, db: FakeDb) => void (mocks.call = { supabase: db, user: { id: userId }, orgId: 'org-1' });
const request = (method: string, body?: unknown) => new Request('https://x.test', { method, body: body === undefined ? undefined : JSON.stringify(body) });
const params = (id: string) => ({ id });

beforeEach(() => void (mocks.call = null));

describe('/api/v1/me/devices', () => {
  it('needs a signed-in caller on every route', async () => {
    expect((await POST({ request: request('POST', {}) } as never)).status).toBe(401);
    expect((await PATCH({ request: request('PATCH', {}), params: params('d1') } as never)).status).toBe(401);
    expect((await DELETE({ request: request('DELETE'), params: params('d1') } as never)).status).toBe(401);
    expect((await PUT({ request: request('PUT', {}), params: params('d1') } as never)).status).toBe(401);
  });

  it('registers, changes settings, marks the open chat and removes, for the caller only', async () => {
    const db = fakeDb({ mobile_devices: [] }, { unique: { mobile_devices: ['token'] } });
    as('ada', db);

    const created = await POST({ request: request('POST', { token: TOKEN, platform: 'ios' }) } as never);
    const { device } = await created.json();
    expect(created.status).toBe(201);
    expect(db.tables.mobile_devices[0]).toMatchObject({ user_id: 'ada', org_id: 'org-1' });

    const patched = await PATCH({ request: request('PATCH', { settings: { finished: false } }), params: params(device.id) } as never);
    expect((await patched.json()).device.settings.finished).toBe(false);

    expect((await PUT({ request: request('PUT', { chat: 'c1' }), params: params(device.id) } as never)).status).toBe(204);
    expect(db.tables.mobile_devices[0]).toMatchObject({ viewing_chat: 'c1' });

    as('bob', db);
    expect((await DELETE({ request: request('DELETE'), params: params(device.id) } as never)).status).toBe(204);
    expect(db.tables.mobile_devices).toHaveLength(1);

    as('ada', db);
    expect((await DELETE({ request: request('DELETE'), params: params(device.id) } as never)).status).toBe(204);
    expect(db.tables.mobile_devices).toHaveLength(0);
  });
});
