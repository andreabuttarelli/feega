import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ call: null as unknown, standing: 'full' as string }));

vi.mock('$lib/server/cloud-sandbox/edit-gate', async (importActual) => ({
  ...(await importActual<typeof import('$lib/server/cloud-sandbox/edit-gate')>()),
  refusalOf: async () => (mocks.standing === 'full' ? null : Response.json({ error: 'read_only', message: ({ read_only: 'This team has more editors than paid seats, so you can only read. Ask the owner to add seats.', read_and_export: 'Payment for this team needs attention, so projects are read only and can still be exported.' } as Record<string, string>)[mocks.standing] }, { status: 403 }))
}));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));

import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { hashOf } from '$lib/server/page-shares/page-shares';
import { POST } from './+server';
import { DELETE } from './[id]/+server';

const ORG = 'org-1';

function as(userId: string, db: FakeDb, role = 'developer') {
  db.tables.orgs_members = [{ org_id: ORG, user_id: userId, role }];
  mocks.call = { supabase: db, user: { id: userId }, orgId: ORG };
}

const post = (body: unknown) => POST({ request: new Request('https://oh.feega.app/api/v1/page-shares', { method: 'POST', body: JSON.stringify(body) }), url: new URL('https://oh.feega.app/api/v1/page-shares') } as never);
const del = (id: string) => DELETE({ request: new Request('https://oh.feega.app', { method: 'DELETE' }), params: { id } } as never);

beforeEach(() => {
  mocks.call = null;
  mocks.standing = 'full';
});

describe('POST /api/v1/page-shares', () => {
  it('answers 401 without credentials', async () => {
    expect((await post({ title: 'Q4', html: '<p>x</p>' })).status).toBe(401);
  });

  it('answers with the id and a link on this origin, and keeps only the hash of the token', async () => {
    const db = fakeDb();
    as('ada', db);

    const response = await post({ title: 'Q4', html: '<p>x</p>' });
    const body = (await response.json()) as { id: string; url: string };

    expect(response.status).toBe(201);
    expect(body.url).toMatch(/^https:\/\/oh\.feega\.app\/v\/[A-Za-z0-9_-]{43}$/);
    expect(db.tables.page_shares[0].token_hash).toBe(hashOf(body.url.split('/v/')[1]));
    expect(body.id).toBe(db.tables.page_shares[0].id);
  });

  it('refuses a team that can only read, with one plain sentence', async () => {
    const db = fakeDb();
    as('ada', db);
    mocks.standing = 'read_only';

    const response = await post({ title: 'Q4', html: '<p>x</p>' });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'read_only', message: expect.stringContaining('Ask the owner to add seats') });
    expect(db.tables.page_shares ?? []).toHaveLength(0);
  });

  it('refuses a viewer of the org', async () => {
    const db = fakeDb();
    as('vic', db, 'viewer');

    expect((await post({ title: 'Q4', html: '<p>x</p>' })).status).toBe(403);
    expect(db.tables.page_shares ?? []).toEqual([]);
  });

  it.each([
    [{ title: '', html: '<p>x</p>' }, 'invalid_title'],
    [{ title: 'Q4' }, 'invalid_html'],
    [{ title: 'Q4', html: 'x'.repeat(1_100_000) }, 'page_too_large']
  ])('refuses %j with %s', async (body, error) => {
    as('ada', fakeDb());

    const response = await post(body);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error });
  });
});

describe('DELETE /api/v1/page-shares/:id', () => {
  it('revokes the link of its owner', async () => {
    const db = fakeDb({ page_shares: [{ id: 'p1', owner_user_id: 'ada', revoked_at: null }] });
    as('ada', db);

    expect((await del('p1')).status).toBe(200);
    expect(db.tables.page_shares[0].revoked_at).toBeTruthy();
  });

  it('answers 404 for the link of somebody else, and leaves it open', async () => {
    const db = fakeDb({ page_shares: [{ id: 'p1', owner_user_id: 'bo', revoked_at: null }] });
    as('ada', db);

    expect((await del('p1')).status).toBe(404);
    expect(db.tables.page_shares[0].revoked_at).toBeNull();
  });
});
