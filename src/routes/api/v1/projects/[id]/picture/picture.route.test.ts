import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ call: null as unknown }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { PATCH, POST } from './+server';

const ORG = 'org-1';
const PROJECT = '11111111-1111-4111-8111-111111111111';

function as(role: string) {
  const db = fakeDb({ orgs_members: [{ org_id: ORG, user_id: 'ada', role }], team_projects: [{ id: PROJECT, org_id: ORG, name: 'shop', picture_off: false }] });
  mocks.call = { supabase: db, user: { id: 'ada' }, orgId: ORG };
}

const upload = (headers: Record<string, string> = {}) =>
  POST({ request: new Request('https://oh.feega.app', { method: 'POST', headers: { 'content-type': 'image/webp', 'x-picture-kind': 'page', ...headers }, body: new Uint8Array(10) }), params: { id: PROJECT } } as never);

const switchTo = (body: unknown) => PATCH({ request: new Request('https://oh.feega.app', { method: 'PATCH', body: JSON.stringify(body) }), params: { id: PROJECT } } as never);

beforeEach(() => {
  mocks.call = null;
});

describe('project picture route', () => {
  it('answers 401 without credentials', async () => {
    expect((await upload()).status).toBe(401);
  });

  it('refuses a viewer', async () => {
    as('viewer');

    expect((await upload()).status).toBe(403);
    expect((await switchTo({ off: true })).status).toBe(403);
  });

  it('refuses a type that is not an image the bucket takes', async () => {
    as('developer');

    expect((await upload({ 'content-type': 'image/png' })).status).toBe(400);
  });

  it('refuses a switch that is not true or false', async () => {
    as('developer');

    expect((await switchTo({ off: 'yes' })).status).toBe(400);
  });
});
