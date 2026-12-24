import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ call: null as unknown, visitor: null as unknown, env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/cloud/visitor-db', () => ({ visitorDb: () => mocks.visitor }));
vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));

import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { dbStore } from '$lib/server/mobile/db-store';
import { hashOf, issueCode } from '$lib/server/mobile/session-code';
import { GET as enter } from '../../../../mobile/enter/+server';
import { POST as mint } from './+server';

const ORG = 'org-1';
const HID = 'abcdefghij';
const SECRET = 'relay-secret';
const ADA = 'ada';
const APP = 'https://oh.feega.app';

const seed = (): FakeDb =>
  fakeDb({
    orgs_members: [
      { org_id: ORG, user_id: ADA, role: 'owner' },
      { org_id: 'org-2', user_id: 'mallory', role: 'owner' }
    ],
    hosts: [{ id: HID, org_id: ORG, owner_user_id: ADA, name: 'Studio', kind: 'cloud', shared: true, revoked_at: null }],
    host_members: [],
    profiles: [{ id: ADA, name: 'Ada', email: 'ada@x.test' }],
    mobile_session_codes: []
  });

const as = (userId: string, db: FakeDb, orgId = ORG) => {
  mocks.call = { supabase: db, user: { id: userId }, orgId };
};

const post = (body: unknown) => mint({ request: new Request(`${APP}/api/v1/mobile/session`, { method: 'POST', body: JSON.stringify(body) }), url: new URL(`${APP}/api/v1/mobile/session`) } as never);

const takeFrom = (db: FakeDb) => ({
  rpc: async (_name: string, { p_hash }: { p_hash: string }) => {
    const row = (db.tables.mobile_session_codes as Record<string, unknown>[]).find((one) => one.code_hash === p_hash && !one.used_at);
    if (!row) {
      return { data: [], error: null };
    }

    row.used_at = new Date().toISOString();

    return { data: [{ target: row.target, user_id: row.user_id, org_id: row.org_id, expires_at: row.expires_at }], error: null };
  }
});

const open = (code: string, db: FakeDb) => enter({ url: new URL(`${APP}/mobile/enter?code=${code}`), locals: { supabase: takeFrom(db) } } as never);

const HOST_OFFLINE = 503;

const relay = (gone: string[] = []) => vi.stubGlobal('fetch', async (url: string) => new Response(null, { status: gone.some((sid) => url.includes(sid)) ? HOST_OFFLINE : 200 }));

afterEach(() => vi.unstubAllGlobals());

beforeEach(() => {
  relay();
  mocks.call = null;
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
  mocks.env.RELAY_SIGNING_SECRET = SECRET;
});

describe('POST /api/v1/mobile/session', () => {
  it('needs a signed-in person', async () => {
    expect((await post({ host: HID })).status).toBe(401);
  });

  it('answers a one-time link and never the editor ticket', async () => {
    const db = seed();
    as(ADA, db);

    const reply = await post({ host: HID });
    const body = (await reply.json()) as { url: string; editorOrigin: string };

    expect(reply.status).toBe(200);
    expect(new URL(body.url).pathname).toBe('/mobile/enter');
    expect(body.url).not.toContain('token=');
    expect(body.editorOrigin).toMatch(/^https?:\/\//);
  });

  it('binds the code to the person who asked', async () => {
    const db = seed();
    as(ADA, db);

    const body = (await (await post({ host: HID })).json()) as { url: string };
    const code = new URL(body.url).searchParams.get('code')!;

    expect(db.tables.mobile_session_codes).toEqual([expect.objectContaining({ code_hash: hashOf(code), user_id: ADA, org_id: ORG })]);
  });

  it('refuses a host of another team', async () => {
    const db = seed();
    as('mallory', db, 'org-2');

    expect((await post({ host: HID })).status).toBe(404);
    expect(db.tables.mobile_session_codes).toEqual([]);
  });
});

const SID = 'qrstuvwxyz';
const LATER = '2099-01-01T00:00:00Z';

const share = (over: Record<string, unknown> = {}) => ({ id: SID, org_id: ORG, project_id: 'p1', team_project_id: 'tp1', host_user_id: 'host-1', project_name: 'Shop', visitor_role: 'editor', visibility: 'org', status: 'live', started_at: '2026-12-24T09:00:00Z', closed_at: null, expires_at: LATER, snapshot_path: null, ...over });

describe('POST /api/v1/mobile/session for a running Cloud project', () => {
  const live = (over: Record<string, unknown> = {}): FakeDb => {
    const db = seed();
    db.tables.share_sessions = [share(over)];
    db.tables.share_members = [];
    mocks.visitor = db;
    as(ADA, db);

    return db;
  };

  it('hands over a one-time link to the running share session of the team', async () => {
    const db = live();

    const reply = await post({ sid: SID });
    const body = (await reply.json()) as { url: string; editorOrigin: string };

    expect(reply.status).toBe(200);
    expect(new URL(body.url).pathname).toBe('/mobile/enter');
    expect(body.editorOrigin).toMatch(/^https?:\/\/qrstuvwxyz\./);
    const [row] = db.tables.mobile_session_codes as { target: string; user_id: string }[];
    expect(row.user_id).toBe(ADA);
    expect(new URL(row.target).pathname).toBe('/__feega/auth');
    expect(new URL(row.target).searchParams.get('token')).toBeTruthy();
  });

  it('follows the live successor when the session ended', async () => {
    const db = live({ status: 'closed', closed_at: '2026-12-24T09:30:00Z' });
    (db.tables.share_sessions as unknown[]).push(share({ id: 'tuvwxyzabc', started_at: '2026-12-24T10:00:00Z' }));

    const reply = await post({ sid: SID });

    expect(reply.status).toBe(200);
    expect((db.tables.mobile_session_codes as { target: string }[])[0].target).toContain('//tuvwxyzabc.');
  });

  it('says the session ended when the one that replaced it never had a host (production, 24 December 2026)', async () => {
    const db = live({ status: 'closed', closed_at: '2026-12-24T09:30:00Z' });
    (db.tables.share_sessions as unknown[]).push(share({ id: 'tuvwxyzabc', started_at: '2026-12-24T10:00:00Z' }));
    relay(['tuvwxyzabc']);

    const reply = await post({ sid: SID });

    expect(reply.status).toBe(409);
    expect(await reply.json()).toMatchObject({ error: 'session_ended' });
    expect(db.tables.mobile_session_codes).toEqual([]);
  });

  it('says the session ended when its host is gone, though its row still says live', async () => {
    const db = live();
    relay([SID]);

    expect((await post({ sid: SID })).status).toBe(409);
    expect(db.tables.mobile_session_codes).toEqual([]);
  });

  it('still hands over the link when the relay does not reply in time', async () => {
    live();
    vi.stubGlobal('fetch', async () => Promise.reject(new Error('timed out')));

    expect((await post({ sid: SID })).status).toBe(200);
  });

  it('says the session ended when nothing replaced it', async () => {
    live({ status: 'closed', closed_at: '2026-12-24T09:30:00Z' });

    expect((await post({ sid: SID })).status).toBe(409);
  });

  it('refuses a stranger of another team, and records nothing', async () => {
    const db = live();
    as('mallory', db, 'org-2');

    expect((await post({ sid: SID })).status).toBe(403);
    expect(db.tables.mobile_session_codes).toEqual([]);
  });

  it('does not know a session that does not exist', async () => {
    live();

    expect((await post({ sid: 'zzzzzzzzzz' })).status).toBe(404);
  });
});

describe('the editor key of an own computer', () => {
  it('stays out of the stored target and rides on the link as a fragment', async () => {
    const db = seed();
    (db.tables.hosts as Record<string, unknown>[])[0].public_key = 'KEY123';
    as(ADA, db);

    const body = (await (await post({ host: HID })).json()) as { url: string };
    const [row] = db.tables.mobile_session_codes as { target: string }[];

    expect(row.target).not.toContain('#');
    expect(body.url.endsWith('#hk=KEY123')).toBe(true);
  });
});

const MISSING_TABLE = { message: 'relation "public.mobile_session_codes" does not exist' };

const withoutMigration = (db: FakeDb): FakeDb =>
  new Proxy(db, {
    get: (target, key) => {
      if (key === 'from') {
        return (table: string) => (table === 'mobile_session_codes' ? { insert: async () => ({ error: MISSING_TABLE }) } : target.from(table));
      }

      return Reflect.get(target, key);
    }
  });

describe('before the migration is applied', () => {
  it('answers 503 and no link, so the phone app keeps its old way in', async () => {
    as(ADA, withoutMigration(seed()));

    const reply = await post({ host: HID });

    expect(reply.status).toBe(503);
    expect(await reply.json()).toEqual({ error: 'mobile_unavailable' });
  });

  it('says the link is gone when the table is not there to open it', async () => {
    const failing = { rpc: async () => ({ data: null, error: MISSING_TABLE }) };

    const reply = await enter({ url: new URL(`${APP}/mobile/enter?code=abc`), locals: { supabase: failing } } as never);

    expect(reply.status).toBe(410);
  });
});

const SID = 'qrstuvwxyz';
const LATER = '2099-01-01T00:00:00Z';

const share = (over: Record<string, unknown> = {}) => ({ id: SID, org_id: ORG, project_id: 'p1', team_project_id: 'tp1', host_user_id: 'host-1', project_name: 'Shop', visitor_role: 'editor', visibility: 'org', status: 'live', started_at: '2026-12-24T09:00:00Z', closed_at: null, expires_at: LATER, snapshot_path: null, ...over });

describe('POST /api/v1/mobile/session for a running Cloud project', () => {
  const live = (over: Record<string, unknown> = {}): FakeDb => {
    const db = seed();
    db.tables.share_sessions = [share(over)];
    db.tables.share_members = [];
    mocks.visitor = db;
    as(ADA, db);

    return db;
  };

  it('hands over a one-time link to the running share session of the team', async () => {
    const db = live();

    const reply = await post({ sid: SID });
    const body = (await reply.json()) as { url: string; editorOrigin: string };

    expect(reply.status).toBe(200);
    expect(new URL(body.url).pathname).toBe('/mobile/enter');
    expect(body.editorOrigin).toMatch(/^https?:\/\/qrstuvwxyz\./);
    const [row] = db.tables.mobile_session_codes as { target: string; user_id: string }[];
    expect(row.user_id).toBe(ADA);
    expect(new URL(row.target).pathname).toBe('/__feega/auth');
    expect(new URL(row.target).searchParams.get('token')).toBeTruthy();
  });

  it('follows the live successor when the session ended', async () => {
    const db = live({ status: 'closed', closed_at: '2026-12-24T09:30:00Z' });
    (db.tables.share_sessions as unknown[]).push(share({ id: 'tuvwxyzabc', started_at: '2026-12-24T10:00:00Z' }));

    const reply = await post({ sid: SID });

    expect(reply.status).toBe(200);
    expect((db.tables.mobile_session_codes as { target: string }[])[0].target).toContain('//tuvwxyzabc.');
  });

  it('says the session ended when nothing replaced it', async () => {
    live({ status: 'closed', closed_at: '2026-12-24T09:30:00Z' });

    expect((await post({ sid: SID })).status).toBe(409);
  });

  it('refuses a stranger of another team, and records nothing', async () => {
    const db = live();
    as('mallory', db, 'org-2');

    expect((await post({ sid: SID })).status).toBe(403);
    expect(db.tables.mobile_session_codes).toEqual([]);
  });

  it('does not know a session that does not exist', async () => {
    live();

    expect((await post({ sid: 'zzzzzzzzzz' })).status).toBe(404);
  });
});

describe('the editor key of an own computer', () => {
  it('stays out of the stored target and rides on the link as a fragment', async () => {
    const db = seed();
    (db.tables.hosts as Record<string, unknown>[])[0].public_key = 'KEY123';
    as(ADA, db);

    const body = (await (await post({ host: HID })).json()) as { url: string };
    const [row] = db.tables.mobile_session_codes as { target: string }[];

    expect(row.target).not.toContain('#');
    expect(body.url.endsWith('#hk=KEY123')).toBe(true);
  });
});

describe('GET /mobile/enter', () => {
  it('sends the web view to the editor once, then says the link is used', async () => {
    const db = seed();
    as(ADA, db);
    const body = (await (await post({ host: HID })).json()) as { url: string };
    const code = new URL(body.url).searchParams.get('code')!;

    const first = await open(code, db);
    const second = await open(code, db);

    expect(first.status).toBe(303);
    expect(first.headers.get('location')).toContain('/__feega/auth?token=');
    expect(second.status).toBe(410);
  });

  it.each(['https://evil.test/__feega/auth?token=t&next=%2F', 'https://oh.feega.app.evil.test/__feega/auth?token=t&next=%2F', 'http://localhost:1/x'])('never redirects to a host that is not the relay or this site: %s', async (target) => {
    mocks.env.SESSION_ORIGIN_TEMPLATE = 'https://{sid}.feega.cloud';
    const db = seed();
    const code = await issueCode(dbStore(db as never), { userId: ADA, orgId: ORG, target, nowMs: Date.now() });

    const reply = await open(code, db);

    expect(reply.status).toBe(410);
    expect(reply.headers.get('location')).toBeNull();
  });

  it('redirects to the relay of a project', async () => {
    mocks.env.SESSION_ORIGIN_TEMPLATE = 'https://{sid}.feega.cloud';
    const db = seed();
    const target = 'https://abcdefghij.feega.cloud/__feega/auth?token=t&next=%2F';
    const code = await issueCode(dbStore(db as never), { userId: ADA, orgId: ORG, target, nowMs: Date.now() });

    expect((await open(code, db)).headers.get('location')).toBe(target);
  });

  it('turns away a missing code', async () => {
    expect((await open('', seed())).status).toBe(410);
  });
});
