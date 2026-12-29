import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ call: null as unknown, visitor: null as unknown, env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/cloud/visitor-db', () => ({ visitorDb: () => mocks.visitor }));
vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));

import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { TokenCheck, verifyToken } from '$lib/server/cloud/token';
import { POST } from './+server';

const ORG = 'org-1';
const SID = 'qrstuvwxyz';
const ADA = 'ada';
const BOB = 'bob';
const APP = 'https://oh.feega.app';
const SECRET = 'relay-secret';
const TICKET_MAX_S = 60;
const MS_PER_SECOND = 1000;

const share = (over: Record<string, unknown> = {}) => ({ id: SID, org_id: ORG, project_id: 'p1', team_project_id: 'tp1', host_user_id: ADA, project_name: 'Shop', visitor_role: 'editor', visibility: 'org', status: 'live', started_at: '2026-12-24T09:00:00Z', closed_at: null, expires_at: '2099-01-01T00:00:00Z', snapshot_path: null, ...over });

const live = (userId: string, over: Record<string, unknown> = {}, apiKey?: unknown): FakeDb => {
  const db = fakeDb({
    orgs_members: [
      { org_id: ORG, user_id: ADA, role: 'owner' },
      { org_id: ORG, user_id: BOB, role: 'member' },
      { org_id: 'org-2', user_id: 'mallory', role: 'owner' }
    ],
    share_sessions: [share(over)],
    share_members: [],
    profiles: [{ id: ADA, name: 'Ada', email: 'ada@x.test' }]
  });
  mocks.visitor = db;
  mocks.call = { supabase: db, user: { id: userId }, orgId: userId === 'mallory' ? 'org-2' : ORG, apiKey };

  return db;
};

const post = (body: unknown = { sid: SID }) => POST({ request: new Request(`${APP}/api/v1/mobile/chat`, { method: 'POST', body: JSON.stringify(body) }) } as never);

beforeEach(() => {
  vi.stubGlobal('fetch', async () => new Response(null, { status: 200 }));
  mocks.call = null;
  mocks.env.RELAY_SIGNING_SECRET = SECRET;
});

afterEach(() => vi.unstubAllGlobals());

describe('POST /api/v1/mobile/chat', () => {
  it('gives the person a short ticket for their project, never to be stored', async () => {
    live(ADA);

    const reply = await post();
    const { url } = (await reply.json()) as { url: string };
    const verdict = await verifyToken(new URL(url).searchParams.get('token')!, SECRET);

    expect(reply.status).toBe(200);
    expect(reply.headers.get('cache-control')).toBe('no-store');
    expect(verdict).toMatchObject({ check: TokenCheck.Valid, claims: { sub: ADA, role: 'editor', aud: 'auth' } });
    expect((verdict as { claims: { exp: number } }).claims.exp - Date.now() / MS_PER_SECOND).toBeLessThanOrEqual(TICKET_MAX_S);
  });

  it('refuses a signed-out caller', async () => {
    expect((await post()).status).toBe(401);
  });

  it('refuses an API key', async () => {
    live(ADA, {}, { org_id: ORG });

    expect((await post()).status).toBe(403);
  });

  it('does not know a project of another team, even with its id', async () => {
    live('mallory');

    expect((await post()).status).toBe(404);
  });

  it('does not know it either when its link is open to anyone', async () => {
    live('mallory', { visibility: 'link' });

    expect((await post()).status).toBe(404);
  });

  it('refuses a person removed from the team, even the one who opened it', async () => {
    const db = live(ADA);
    db.tables.orgs_members = [];

    expect((await post()).status).toBe(404);
  });

  it('refuses a person removed from this project', async () => {
    const db = live(BOB);
    db.tables.share_members = [{ session_id: SID, user_id: BOB, role: 'editor', removed_at: '2026-12-24T10:00:00Z' }];

    expect((await post()).status).toBe(403);
  });

  it('refuses a viewer with a plain sentence, whatever role it claims', async () => {
    live(BOB, { visitor_role: 'viewer' });

    const reply = await post({ sid: SID, role: 'editor' });

    expect(reply.status).toBe(403);
    expect(await reply.json()).toEqual({ error: 'You can read this project but not write in it.' });
  });

  it('refuses an expired one', async () => {
    live(ADA, { expires_at: '2020-01-01T00:00:00Z' });

    expect((await post()).status).toBe(409);
  });
});
