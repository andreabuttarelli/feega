import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ call: null as unknown, env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));

import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { Audience, TokenCheck, verifyToken } from '$lib/server/cloud/token';
import { POST as attach } from './[id]/attach/+server';
import { readOwnerGrant } from '$lib/server/cloud/owner-grant';
import { POST as ticket } from './[id]/ticket/+server';

const ORG = 'org-1';
const OTHER_ORG = 'org-2';
const HID = 'abcdefghij';
const SECRET = 'relay-secret';
const OWNER = 'owner-1';

function seed(over: Record<string, unknown> = {}, members: Record<string, unknown>[] = []): FakeDb {
  return fakeDb({
    orgs_members: [
      { org_id: ORG, user_id: OWNER, role: 'owner' },
      { org_id: ORG, user_id: 'ada', role: 'developer' },
      { org_id: ORG, user_id: 'vera', role: 'viewer' },
      { org_id: OTHER_ORG, user_id: 'mallory', role: 'owner' }
    ],
    hosts: [{ id: HID, org_id: ORG, owner_user_id: OWNER, name: 'Studio Mac', kind: 'own', shared: true, revoked_at: null, ...over }],
    host_members: members,
    profiles: [
      { id: 'ada', name: 'Ada', email: 'ada@x.test' },
      { id: 'vera', name: 'Vera', email: 'vera@x.test' },
      { id: OWNER, name: 'Olive', email: 'olive@x.test' }
    ]
  });
}

function as(userId: string, db: FakeDb, orgId = ORG) {
  mocks.call = { supabase: db, user: { id: userId }, orgId };
}

type Route = (event: never) => Response | Promise<Response>;

const call = (route: Route, id = HID) => route({ request: new Request('https://oh.feega.app', { method: 'POST' }), params: { id } } as never);

async function claimsOf(response: Response, key: 'url' | 'ticket') {
  const body = (await response.json()) as Record<string, string>;
  const raw = key === 'url' ? new URL(body.url).searchParams.get('token')! : body.ticket;
  const verdict = await verifyToken(raw, SECRET);
  if (verdict.check !== TokenCheck.Valid) {
    throw new Error('token not valid');
  }

  return verdict.claims;
}

beforeEach(() => {
  mocks.call = null;
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
  mocks.env.RELAY_SIGNING_SECRET = SECRET;
});

describe('POST /api/v1/hosts/:id/attach, the owner device grant', () => {
  const OWNER_SECRET = 'owner-only-secret';
  const grantOf = async (response: Response) => ((await response.json()) as { ownerGrant: string | null }).ownerGrant;

  beforeEach(() => {
    mocks.env.OWNER_GRANT_SECRET = OWNER_SECRET;
  });

  it('gives the owner of a computer a grant that names the host and the owner', async () => {
    as(OWNER, seed({ public_key: 'PUBLIC-KEY-OF-THE-HOST' }));

    const grant = await grantOf(await call(attach));

    expect(await readOwnerGrant(OWNER_SECRET, grant!, Date.now())).toMatchObject({ hostId: HID, userId: OWNER });
  });

  it('gives nobody else a grant: not a developer teammate, a viewer, nor an org admin', async () => {
    const db = seed({ public_key: 'PUBLIC-KEY-OF-THE-HOST' });
    db.tables.orgs_members.push({ org_id: ORG, user_id: 'boss', role: 'admin' });
    db.tables.profiles.push({ id: 'boss', name: 'Boss', email: 'boss@x.test' });

    for (const user of ['ada', 'vera', 'boss']) {
      as(user, db);
      const response = await call(attach);

      expect(response.status).toBe(200);
      expect(await grantOf(response)).toBeNull();
    }
  });

  it('gives no grant for a computer with no host key, because the channel could not be sealed', async () => {
    as(OWNER, seed());

    expect(await grantOf(await call(attach))).toBeNull();
  });

  it('gives no grant while the server has no grant key', async () => {
    delete mocks.env.OWNER_GRANT_SECRET;
    as(OWNER, seed({ public_key: 'PUBLIC-KEY-OF-THE-HOST' }));

    expect(await grantOf(await call(attach))).toBeNull();
  });

  it('never puts the grant in the address the relay receives', async () => {
    as(OWNER, seed({ public_key: 'PUBLIC-KEY-OF-THE-HOST' }));

    const body = (await (await call(attach)).json()) as { url: string; ownerGrant: string };

    expect(body.url).not.toContain(body.ownerGrant);
  });
});

describe('POST /api/v1/hosts/:id/attach', () => {
  it('answers 401 without credentials', async () => {
    expect((await call(attach)).status).toBe(401);
  });

  it('hands an org developer an editor ticket stamped with the member id and name', async () => {
    const db = seed();
    as('ada', db);

    const response = await call(attach);
    const claims = await claimsOf(response, 'url');

    expect(response.status).toBe(200);
    expect(claims).toMatchObject({ sid: HID, role: 'editor', sub: 'ada', org: ORG, name: 'Ada', aud: Audience.Auth });
  });

  it('tells the client which key the host proves itself with, so it can seal what it sends', async () => {
    as('ada', seed({ public_key: 'PUBLIC-KEY-OF-THE-HOST' }));

    const body = (await (await call(attach)).json()) as Record<string, unknown>;

    expect(body.hostKey).toBe('PUBLIC-KEY-OF-THE-HOST');
  });

  it('puts the host key in the fragment of the sign-in address, which the relay never receives', async () => {
    as('ada', seed({ public_key: 'PUBLIC-KEY-OF-THE-HOST' }));

    const body = (await (await call(attach)).json()) as { url: string };

    expect(new URL(body.url).hash).toBe('#hk=PUBLIC-KEY-OF-THE-HOST');
    expect(new URL(body.url).searchParams.get('hk')).toBeNull();
  });

  it('says nothing about a key for a host that has none', async () => {
    as('ada', seed());

    expect(((await (await call(attach)).json()) as Record<string, unknown>).hostKey).toBeNull();
  });

  it('makes the client session last 10 minutes', async () => {
    as('ada', seed());

    const claims = await claimsOf(await call(attach), 'url');

    expect(claims.sx! - Math.floor(Date.now() / 1000)).toBeGreaterThan(9 * 60);
    expect(claims.sx! - Math.floor(Date.now() / 1000)).toBeLessThanOrEqual(10 * 60);
  });

  it('hands an org viewer a viewer ticket', async () => {
    as('vera', seed());

    expect((await claimsOf(await call(attach), 'url')).role).toBe('viewer');
  });

  it('never lifts a member above the org role, even when the host row says editor', async () => {
    as('vera', seed({}, [{ host_id: HID, org_id: ORG, user_id: 'vera', role: 'editor', removed_at: null }]));

    expect((await claimsOf(await call(attach), 'url')).role).toBe('viewer');
  });

  it('keeps someone outside the org out and does not reveal the host exists', async () => {
    as('mallory', seed(), OTHER_ORG);

    const response = await call(attach);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'host_not_found' });
  });

  it('refuses a revoked host with 410', async () => {
    as('ada', seed({ revoked_at: '2026-12-18T10:00:00Z' }));

    expect((await call(attach)).status).toBe(410);
  });

  it('refuses a member the admin removed from the host', async () => {
    as('ada', seed({}, [{ host_id: HID, org_id: ORG, user_id: 'ada', role: 'editor', removed_at: '2026-12-18T10:00:00Z' }]));

    expect((await call(attach)).status).toBe(403);
  });

  it('refuses a member while the owner keeps the host to themselves, and lets the owner in', async () => {
    const db = seed({ shared: false });

    as('ada', db);
    expect((await call(attach)).status).toBe(403);

    as(OWNER, db);
    expect((await call(attach)).status).toBe(200);
  });

  it('records the member on the host so an admin can see and revoke them', async () => {
    const db = seed();
    as('ada', db);

    await call(attach);

    expect(db.tables.host_members).toMatchObject([{ host_id: HID, org_id: ORG, user_id: 'ada', role: 'editor' }]);
  });

  it('answers 404 for an id that is not a host id', async () => {
    as('ada', seed());

    expect((await call(attach, 'nope')).status).toBe(404);
  });
});

describe('POST /api/v1/hosts/:id/ticket', () => {
  it('gives the owner a host token for the relay', async () => {
    as(OWNER, seed());

    const claims = await claimsOf(await call(ticket), 'ticket');

    expect(claims).toMatchObject({ sid: HID, role: 'host', sub: OWNER, org: ORG, aud: Audience.Host, perm: true });
  });

  it('refuses an org member who is not the owner', async () => {
    as('ada', seed());

    expect((await call(ticket)).status).toBe(403);
  });

  it('refuses the owner once the host is revoked', async () => {
    as(OWNER, seed({ revoked_at: '2026-12-18T10:00:00Z' }));

    expect((await call(ticket)).status).toBe(410);
  });
});
