import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Audience, verifyToken } from '../../../../../../../packages/share-protocol/src/token';
import { isSid } from '../../../../../../../packages/share-protocol/src/sid';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';

const PROJECT = '11111111-1111-1111-1111-111111111111';
const SECRET = 'relay-secret';
const ORIGIN = 'https://oh.feega.app';

const world = vi.hoisted(() => ({ role: 'developer' as string, unpaid: false, user: '' }));

const relay = vi.hoisted(() => ({ env: {} as Record<string, string> }));

vi.mock('$env/dynamic/private', () => relay);
vi.mock('$lib/server/cloud-vm/config', () => ({ cloudSecret: () => 'secret', githubApp: () => null, realtimeOf: () => ({ url: 'https://live.test', key: 'k' }), roomJwtSecret: () => undefined }));
vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async () => (world.role ? [{ org: { id: 'org-1' }, role: world.role }] : []) }));
vi.mock('$lib/server/repos/profiles', () => ({ ensureProfile: async () => ({ displayName: 'Mara', picture: null }) }));
vi.mock('$lib/server/github-account/team-live', () => ({ liveTeamDeps: () => ({}), teamInstallationIds: async () => [77] }));
vi.mock('$lib/server/cloud-sandbox/edit-gate', () => ({ refusalOf: async () => (world.unpaid ? Response.json({ error: 'read_only' }, { status: 403 }) : null) }));
vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({
    call: {
      user: { id: world.user },
      orgId: 'org-1',
      apiKey: null,
      supabase: fakeDb({ team_projects: world.role ? [{ id: PROJECT, org_id: 'org-1', name: 'Shop', repo: 'acme/shop', branch: 'main' }] : [], orgs_members: [{ org_id: 'org-1', user_id: world.user, role: world.role }] })
    }
  })
}));

import { POST } from './+server';

async function ticketOf(response: Response) {
  const { url, role, token } = await response.json();
  const verdict = await verifyToken(token, [{ kid: '', secret: SECRET }]);

  return { url, role, claims: verdict.ok ? verdict.claims : null };
}

const enter = async ({ board = 'launch', project = PROJECT, origin = ORIGIN as string | null } = {}): Promise<Response> => {
  const url = new URL(`${ORIGIN}/api/cloud/boards/${encodeURIComponent(board)}/room?project=${project}`);
  const headers = { get: (name: string) => (name === 'origin' ? origin : null) };

  return (POST as unknown as (e: unknown) => Promise<Response>)({ url, params: { board }, request: { method: 'POST', headers, json: async () => ({}) }, cookies: { get: () => undefined }, locals: { safeGetSession: async () => ({ user: { id: world.user, email: 'mara@bakery.example' }, session: { access_token: 't' } }), db: async () => ({}) } });
};

let users = 0;

beforeEach(() => {
  Object.assign(world, { role: 'developer', unpaid: false, user: `user-${users++}` });
  relay.env = { RELAY_SIGNING_SECRET: SECRET, RELAY_HTTP_URL: 'https://relay.test' };
});

describe('entering the room of a board', () => {
  it('lets someone who may edit send', async () => {
    const response = await enter();

    expect(response.status).toBe(200);
    const { url, role, claims } = await ticketOf(response);
    expect({ url, role }).toEqual({ url: 'wss://relay.test/board', role: 'editor' });
    expect(claims).toMatchObject({ role: 'editor', sub: world.user, aud: Audience.Board, name: 'Mara' });
    expect(isSid(claims!.sid)).toBe(true);
    expect(claims!.exp * 1000 - Date.now()).toBeLessThanOrEqual(2 * 60 * 1000);
  });

  it.each([{ role: 'viewer' }, { unpaid: true }])('lets %j look and nothing more', async (who) => {
    Object.assign(world, who);

    expect(await ticketOf(await enter())).toMatchObject({ role: 'viewer', claims: { role: 'viewer' } });
  });

  it('keeps one room for each board', async () => {
    const [one, other] = [await ticketOf(await enter()), await ticketOf(await enter({ board: 'menu' }))];

    expect(one.claims!.sid).not.toBe(other.claims!.sid);
    expect((await ticketOf(await enter())).claims!.sid).toBe(one.claims!.sid);
  });

  it('gives no ticket for a project that is not of this team', async () => {
    expect((await enter({ project: '22222222-2222-2222-2222-222222222222' })).status).toBe(404);
  });

  it('gives no more tickets after too many in a minute', async () => {
    const statuses: number[] = [];
    for (let at = 0; at < 40; at++) {
      statuses.push((await enter({ board: `board-${at}` })).status);
    }

    expect(statuses[0]).toBe(200);
    expect(statuses.at(-1)).toBe(429);
  });

  it('stays quiet when live editing is not set up', async () => {
    relay.env = {};

    expect((await enter()).status).toBe(204);
  });

  it.each([{ origin: 'https://evil.test' }, { origin: null }, { board: '../launch' }])('gives no seat to %j', async (sent) => {
    expect((await enter(sent)).ok).toBe(false);
  });

  it.each(['', 'content_editor'])('gives no seat to someone whose role is "%s"', async (role) => {
    world.role = role;

    expect((await enter()).ok).toBe(false);
  });
});
