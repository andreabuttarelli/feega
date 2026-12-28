import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ caller: null as unknown }));

vi.mock('$lib/server/cli-auth', () => ({
  authenticate: async () => (mocks.caller ? mocks.caller : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) }),
  openOrg: async () => ({ error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { GET } from './+server';

const MISSING_TABLE = { code: '42P01', message: 'relation "public.mobile_devices" does not exist' };

const request = () => ({ request: new Request('https://x.test/api/v1/me/devices', { method: 'GET' }) }) as never;

const as = (userId: string, rows: Record<string, unknown>[] = []) =>
  void (mocks.caller = { supabase: fakeDb({ mobile_devices: rows }), user: { id: userId } });

beforeEach(() => {
  mocks.caller = null;
});

describe('GET /api/v1/me/devices', () => {
  it('refuses a call without a session', async () => {
    expect((await GET(request())).status).toBe(401);
  });

  it('lists only the caller devices without push tokens', async () => {
    as('ada', [
      { id: 'd1', org_id: 'org-1', user_id: 'ada', platform: 'ios', token: 'ExponentPushToken[secret]', settings: { answers: true }, last_seen_at: '2026-12-28T10:00:00Z' },
      { id: 'd2', org_id: 'org-1', user_id: 'bob', platform: 'ios', token: 'ExponentPushToken[other]', settings: {}, last_seen_at: null }
    ]);

    const response = await GET(request());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.devices).toEqual([{ id: 'd1', platform: 'ios', settings: { answers: true, proposals: true, finished: true, hideTitle: false }, lastSeenAt: '2026-12-28T10:00:00Z' }]);
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  it('returns an empty list when the caller has no registered devices', async () => {
    as('ada', []);

    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ devices: [] });
  });

  it('answers 503 when the table does not exist yet', async () => {
    mocks.caller = {
      supabase: { from: () => ({ select: () => ({ eq: async () => ({ data: null, error: MISSING_TABLE }) }) }) },
      user: { id: 'ada' }
    };

    const response = await GET(request());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'push_unavailable' });
  });
});
