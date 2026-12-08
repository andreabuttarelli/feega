import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ call: null as unknown }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { GET, PUT } from './+server';

const put = (body: unknown) => PUT({ request: new Request('https://oh.feega.app', { method: 'PUT', body: JSON.stringify(body) }) } as never);
const list = () => GET({ request: new Request('https://oh.feega.app') } as never);

beforeEach(() => {
  mocks.call = null;
});

describe('site pairings', () => {
  it('answers 401 without credentials', async () => {
    expect((await list()).status).toBe(401);
  });

  it('registers a site origin and lists it for the same user only', async () => {
    const db = fakeDb({}, { unique: { site_pairings: ['user_id', 'origin'] } });
    mocks.call = { supabase: db, user: { id: 'ada' }, orgId: 'org-1' };

    expect((await put({ origin: 'https://cliente.com', repo: 'agency/cliente', branch: 'main' })).status).toBe(200);
    expect((await put({ origin: 'https://cliente.com', repo: 'agency/cliente', branch: 'staging' })).status).toBe(200);

    const mine = await (await list()).json();
    expect(mine.pairings).toHaveLength(1);
    expect(mine.pairings[0]).toMatchObject({ origin: 'https://cliente.com', repo: 'agency/cliente', branch: 'staging' });

    mocks.call = { supabase: db, user: { id: 'bob' }, orgId: 'org-1' };
    expect((await (await list()).json()).pairings).toEqual([]);
  });

  it('rejects an origin with a path and a malformed repo', async () => {
    mocks.call = { supabase: fakeDb(), user: { id: 'ada' }, orgId: 'org-1' };

    expect((await put({ origin: 'https://cliente.com/x', repo: 'a/b', branch: 'main' })).status).toBe(400);
    expect((await put({ origin: 'https://cliente.com', repo: '../b', branch: 'main' })).status).toBe(400);
  });
});
