import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ db: null as unknown, user: { id: '3f2a9c10-aaaa-4bbb-8ccc-123456789abc' } as { id: string } }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({ call: { supabase: mocks.db, user: mocks.user, orgId: 'org-1' } })
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { carryRefOf } from '../../../../packages/carry-on/src/ref';
import { gitGithub, type GitHub } from '../cloud-sandbox/testing/git-github';
import { Visibility } from '../cloud-sandbox/visibility';
import type { Installation } from '../cloud-sandbox/write-access';
import { MESSAGE_OF, snapshotHandler, type CarryServer } from './handlers';
import { CarryRefusal } from './save';

const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const NO_REPO = '44444444-4444-4444-8444-444444444444';
const PLACE = 'laptop-0001';
const FIX_URL = 'https://github.com/apps/feega/installations/new';
const WRITING: Installation = { id: 1, owner: 'acme', url: FIX_URL, contentsWrite: true, selection: 'all', suspended: false };

const hubs: GitHub[] = [];

afterEach(() => hubs.splice(0).forEach((hub) => hub.discard()));

function world(options: { role?: string; enabled?: boolean; visibility?: Visibility; installations?: Installation[]; connected?: boolean } = {}) {
  const { role = 'developer', enabled = true, visibility = Visibility.Private, installations = [WRITING], connected = true } = options;
  const hub = gitHub();
  const base = hub.push({ 'index.html': 'old\n' });
  mocks.db = fakeDb({
    team_projects: [
      { id: PROJECT, org_id: ORG, name: 'shop', repo: 'acme/shop', branch: 'main' },
      { id: NO_REPO, org_id: ORG, name: 'blank', repo: null, branch: null }
    ],
    orgs_members: [{ org_id: ORG, user_id: mocks.user.id, role }]
  });
  const server: CarryServer = {
    enabled,
    hubFor: async () => (connected ? { gh: { ...hub, visibility: async () => visibility }, port: { installations: async () => installations, repos: async () => [] } } : null),
    installUrl: async () => FIX_URL
  };
  const body = (extra: Record<string, unknown> = {}) => ({ project: PROJECT, place: PLACE, base, files: [{ path: 'a.txt', mode: '100644', base64: Buffer.from('work\n').toString('base64') }], ...extra });
  const send = async (raw: Record<string, unknown>) => {
    const response = await snapshotHandler({ sessionToken: 'jwt' }, raw, server);

    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };

  return { hub, base, body, send };
}

function gitHub(): GitHub {
  const hub = gitGithub();
  hubs.push(hub);

  return hub;
}

const nothingWritten = (hub: GitHub): void => expect(() => hub.head(carryRefOf({ person: mocks.user.id, place: PLACE }))).toThrow();

describe('the route that receives a snapshot', () => {
  it('writes the work on the ref of this person and place, and says where', async () => {
    const { hub, send, body } = world();

    const { status, body: answer } = await send(body());

    expect(status).toBe(200);
    expect(answer).toMatchObject({ ok: true, ref: carryRefOf({ person: mocks.user.id, place: PLACE }) });
    expect(hub.paths(answer.ref as string)).toEqual(['a.txt', 'index.html']);
  });

  it('keeps two people on two refs', async () => {
    const { hub, send, body } = world();
    const first = (await send(body())).body.ref as string;
    mocks.user = { id: '9d8c7b6a-bbbb-4ccc-8ddd-0123456789ab' };
    mocks.db = fakeDb({ team_projects: [{ id: PROJECT, org_id: ORG, name: 'shop', repo: 'acme/shop', branch: 'main' }], orgs_members: [{ org_id: ORG, user_id: mocks.user.id, role: 'developer' }] });

    const second = (await send(body())).body.ref as string;

    expect(second).not.toBe(first);
    expect(hub.head(first)).toBeTruthy();
    expect(hub.head(second)).toBeTruthy();
    mocks.user = { id: '3f2a9c10-aaaa-4bbb-8ccc-123456789abc' };
  });

  it('does not exist while the flag is off, and writes nothing', async () => {
    const { hub, send, body } = world({ enabled: false });

    expect((await send(body())).status).toBe(404);
    nothingWritten(hub);
  });

  it('refuses a person who may only look', async () => {
    const { hub, send, body } = world({ role: 'viewer' });

    expect((await send(body())).status).toBe(403);
    nothingWritten(hub);
  });

  it('refuses a project that is not the team\'s, a project with no repository, and a team without GitHub', async () => {
    expect((await world().send(world().body({ project: '55555555-5555-4555-8555-555555555555' }))).status).toBe(404);
    const noRepo = world();
    expect(await noRepo.send(noRepo.body({ project: NO_REPO }))).toMatchObject({ status: 409, body: { error: 'no_repo' } });
    const unconnected = world({ connected: false });
    expect(await unconnected.send(unconnected.body())).toMatchObject({ status: 409, body: { error: 'github_not_connected' } });
  });

  it.each([
    ['not a snapshot', { files: 'nope' }],
    ['a path that leaves the project', { files: [{ path: '../x', mode: '100644', base64: 'aGk=' }] }],
    ['a place that names nothing', { place: '--//' }]
  ])('refuses %s', async (_name, extra) => {
    const { hub, send, body } = world();

    expect((await send(body(extra))).status).toBe(400);
    nothingWritten(hub);
  });

  it('tells in plain words that the app cannot write, with the button to fix it, and writes nothing', async () => {
    const { hub, send, body } = world({ installations: [] });

    const { status, body: answer } = await send(body());

    expect(status).toBe(403);
    expect(answer).toEqual({ error: CarryRefusal.NoWrite, message: MESSAGE_OF[CarryRefusal.NoWrite], fixUrl: FIX_URL });
    nothingWritten(hub);
  });

  it('keeps the work off a public repository', async () => {
    const { hub, send, body } = world({ visibility: Visibility.Public });

    expect(await send(body())).toMatchObject({ status: 409, body: { error: CarryRefusal.PublicRepo, message: MESSAGE_OF[CarryRefusal.PublicRepo] } });
    nothingWritten(hub);
  });

  it('never puts a secret on GitHub, even from a computer that sent one', async () => {
    const { hub, send, body } = world();

    const { body: answer } = await send(body({ files: [{ path: '.env', mode: '100644', base64: Buffer.from('A=1\n').toString('base64') }, { path: 'a.txt', mode: '100644', base64: 'aGk=' }] }));

    expect(hub.paths(answer.ref as string)).not.toContain('.env');
    expect(answer.held).toEqual([{ path: '.env', reason: 'env-file' }]);
  });
});
