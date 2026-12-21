import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ db: null as unknown, env: {} as Record<string, string | undefined>, call: null as null | { user: { id: string }; orgId: string; supabase: unknown } }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/db/client', () => ({ createServiceRoleDb: () => mocks.db }));
vi.mock('$lib/server/cli-auth', () => ({ openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) }) }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { POST } from './+server';

const MINE = 'ExponentPushToken[mine-1]';
const THEIRS = 'ExponentPushToken[theirs-1]';

let expoCalls: unknown[][];

const post = (body: unknown) => POST({ request: new Request('https://x.test', { method: 'POST', body: JSON.stringify(body) }) } as never);
const answer = { kind: 'answer', agent: 'Designer', chat: 'c1' };

beforeEach(() => {
  mocks.call = null;
  mocks.env.EXPO_PUSH_URL = 'https://expo.fake/push';
  expoCalls = [];
  mocks.db = fakeDb({
    mobile_devices: [
      { id: 'd1', org_id: 'org-1', user_id: 'ada', platform: 'ios', token: MINE, settings: {} },
      { id: 'd2', org_id: 'org-1', user_id: 'bob', platform: 'ios', token: THEIRS, settings: {} }
    ],
    mobile_push_sends: []
  });
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as unknown[];
    expoCalls.push(body);
    return new Response(JSON.stringify({ data: body.map(() => ({ status: 'ok', id: 't' })) }), { status: 200 });
  });
});

describe('POST /api/v1/me/push', () => {
  it('sends nothing when signed out', async () => {
    expect((await post({ events: [answer] })).status).toBe(401);
    expect(expoCalls).toEqual([]);
  });

  it('pushes only to the devices of the caller, whoever the body names', async () => {
    mocks.call = { user: { id: 'ada' }, orgId: 'org-1', supabase: null };

    const response = await post({ events: [answer], userId: 'bob', to: THEIRS });

    expect(await response.json()).toEqual({ outcome: 'sent', devices: 1 });
    expect(expoCalls[0]).toMatchObject([{ to: MINE, title: 'Designer', body: 'Needs your answer' }]);
    expect(JSON.stringify(expoCalls)).not.toContain(THEIRS);
  });
});
