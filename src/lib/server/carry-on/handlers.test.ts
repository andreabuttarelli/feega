import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ db: null as unknown, user: { id: '3f2a9c10-aaaa-4bbb-8ccc-123456789abc' } as { id: string } }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({ call: { supabase: mocks.db, user: mocks.user, orgId: 'org-1' } })
}));

import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { carryRefOf } from '../../../../packages/carry-on/src/ref';
import { gunzipSync } from 'node:zlib';
import { CloudAction } from '../cloud/plan';
import { memoryCopies } from '../cloud-sandbox/copy';
import { gitGithub, type GitHub } from '../cloud-sandbox/testing/git-github';
import { Visibility } from '../cloud-sandbox/visibility';
import type { Installation } from '../cloud-sandbox/write-access';
import { MESSAGE_OF, newerHandler, snapshotHandler, type CarryServer } from './handlers';
import { carryCopyPath } from '../../../../packages/carry-on/src/copy-path';
import { CarryRefusal } from './save';

const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const NO_REPO = '44444444-4444-4444-8444-444444444444';
const PLACE = 'laptop-0001';
const FIX_URL = 'https://github.com/apps/feega/installations/new';
const WRITING: Installation = { id: 1, owner: 'acme', url: FIX_URL, contentsWrite: true, selection: 'all', suspended: false };

const hubs: GitHub[] = [];

afterEach(() => hubs.splice(0).forEach((hub) => hub.discard()));

function world(options: { role?: string; enabled?: boolean; visibility?: Visibility; installations?: Installation[]; connected?: boolean; allowed?: (action: CloudAction) => boolean } = {}) {
  const { role = 'developer', enabled = true, visibility = Visibility.Private, installations = [WRITING], connected = true, allowed = () => true } = options;
  const copies = memoryCopies();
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
    copies,
    saved: async () => null,
    allowed: async (_opened, action) => allowed(action),
    installUrl: async () => FIX_URL
  };
  const body = (extra: Record<string, unknown> = {}) => ({ project: PROJECT, place: PLACE, base, files: [{ path: 'a.txt', mode: '100644', base64: Buffer.from('work\n').toString('base64') }], ...extra });
  const send = async (raw: Record<string, unknown>) => {
    const response = await snapshotHandler({ sessionToken: 'jwt' }, raw, server);

    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };

  return { hub, base, body, send, copies, db: mocks.db as FakeDb };
}

function gitHub(): GitHub {
  const hub = gitGithub();
  hubs.push(hub);

  return hub;
}

const nothingWritten = (hub: GitHub): void => expect(() => hub.head(carryRefOf({ person: mocks.user.id, place: PLACE }))).toThrow();

describe('the mark that tells a project has carried work', () => {
  const readyAt = (db: FakeDb) => db.tables.team_projects.find((row) => row.id === PROJECT)?.carry_ready_at;

  it('is set when a snapshot is saved', async () => {
    const { send, body, db } = world();

    await send(body());

    expect(typeof readyAt(db)).toBe('string');
  });

  it('is set when the work goes to the private copy', async () => {
    const { send, body, db } = world({ visibility: Visibility.Public });

    await send(body());

    expect(typeof readyAt(db)).toBe('string');
  });

  it('is not set when the save is refused', async () => {
    const { send, body, db } = world({ installations: [] });

    await send(body());

    expect(readyAt(db)).toBeUndefined();
  });

  it('is not set while the flag is off', async () => {
    const { send, body, db } = world({ enabled: false });

    await send(body());

    expect(readyAt(db)).toBeUndefined();
  });

  it('leaves the save alone when the column does not exist yet', async () => {
    const { send, body, db } = world();
    const missingColumn = { message: 'column team_projects.carry_ready_at does not exist' };
    mocks.db = { ...db, from: (table: string) => (table === 'team_projects' ? { ...db.from(table), update: () => ({ eq: async () => ({ error: missingColumn }) }) } : db.from(table)) };

    expect((await send(body())).status).toBe(200);
  });
});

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

  it('refuses a project that is not the team\'s, and a project with no repository', async () => {
    expect((await world().send(world().body({ project: '55555555-5555-4555-8555-555555555555' }))).status).toBe(404);
    const noRepo = world();
    expect(await noRepo.send(noRepo.body({ project: NO_REPO }))).toMatchObject({ status: 409, body: { error: 'no_repo' } });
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

  it('keeps the work of a public repository in the private copy, changes only, one per person and place', async () => {
    const { hub, send, body, copies, base } = world({ visibility: Visibility.Public });

    const { status, body: answer } = await send(body({ files: [{ path: 'a.txt', mode: '100644', base64: Buffer.from('work\n').toString('base64') }, { path: 'gone.txt', deleted: true }] }));
    const path = carryCopyPath({ orgId: ORG, projectId: PROJECT, ref: answer.ref as string })!;

    expect(status).toBe(200);
    expect(answer).toMatchObject({ ok: true, place: 'private-copy' });
    expect(JSON.parse(gunzipSync(copies.held.get(path)!).toString())).toEqual({ base, files: [{ path: 'a.txt', mode: '100644', base64: Buffer.from('work\n').toString('base64') }], deleted: ['gone.txt'] });
    expect([...copies.held.keys()]).toEqual([path]);
    expect(() => hub.head(answer.ref as string)).toThrow();
  });

  it('replaces the copy of the same person and place on the next snapshot', async () => {
    const { send, body, copies } = world({ visibility: Visibility.Public });
    await send(body());
    await send(body({ files: [{ path: 'b.txt', mode: '100644', base64: 'aGk=' }] }));

    expect(copies.held.size).toBe(1);
    expect(gunzipSync([...copies.held.values()][0]).toString()).toContain('b.txt');
  });

  it('keeps the work in the private copy when the visibility cannot be read, or the team has no GitHub', async () => {
    for (const options of [{ visibility: Visibility.Unknown }, { connected: false }]) {
      const { send, body, copies } = world(options);

      expect(await send(body())).toMatchObject({ status: 200, body: { place: 'private-copy' } });
      expect(copies.held.size).toBe(1);
    }
  });

  it('holds a secret out of the private copy too', async () => {
    const { send, body, copies } = world({ visibility: Visibility.Public });

    const { body: answer } = await send(body({ files: [{ path: '.env', mode: '100644', base64: Buffer.from('A=1\n').toString('base64') }] }));

    expect(answer.held).toEqual([{ path: '.env', reason: 'env-file' }]);
    expect(gunzipSync([...copies.held.values()][0]).toString()).not.toContain('.env');
  });

  it('asks the plan once per place, so the private copy can be limited to Pro on its own', async () => {
    const onlyGithub = (action: CloudAction) => action === CloudAction.CarryGithubRef;
    const publicRepo = world({ visibility: Visibility.Public, allowed: onlyGithub });
    const privateRepo = world({ visibility: Visibility.Private, allowed: onlyGithub });

    expect(await publicRepo.send(publicRepo.body())).toMatchObject({ status: 402, body: { error: 'plan_required', message: expect.stringContaining('Pro plan') } });
    expect(publicRepo.copies.held.size).toBe(0);
    expect((await privateRepo.send(privateRepo.body())).status).toBe(200);
  });

  it('never puts a secret on GitHub, even from a computer that sent one', async () => {
    const { hub, send, body } = world();

    const { body: answer } = await send(body({ files: [{ path: '.env', mode: '100644', base64: Buffer.from('A=1\n').toString('base64') }, { path: 'a.txt', mode: '100644', base64: 'aGk=' }] }));

    expect(hub.paths(answer.ref as string)).not.toContain('.env');
    expect(answer.held).toEqual([{ path: '.env', reason: 'env-file' }]);
  });
});

describe('the route that tells a computer about newer work', () => {
  const OTHER_PLACE = 'desktop-0002';

  async function otherComputerWorked(hub: GitHub, base: string) {
    const blob = await hub.blob('acme/shop', Buffer.from('desktop\n').toString('base64'));
    const tree = await hub.tree('acme/shop', await hub.baseTree('acme/shop', base), [{ path: 'b.txt', mode: '100644', type: 'blob', sha: blob }]);
    await hub.moveRef('acme/shop', carryRefOf({ person: mocks.user.id, place: OTHER_PLACE }), await hub.commit('acme/shop', { message: 'work', tree, parent: base }));
  }

  const ask = async (raw: Record<string, unknown>, server: CarryServer) => {
    const response = await newerHandler({ sessionToken: 'jwt' }, raw, server);

    return { status: response.status, body: (await response.json()) as { newer: { from: string; files: { path: string }[] } | null } };
  };

  it('tells what another computer of the person carried', async () => {
    const { hub, base, serverOf } = worldWithServer();
    await otherComputerWorked(hub, base);

    const { status, body } = await ask({ project: PROJECT, place: PLACE }, serverOf());

    expect(status).toBe(200);
    expect(body.newer).toMatchObject({ from: 'another computer' });
    expect(body.newer?.files.map((file) => file.path)).toEqual(['b.txt']);
  });

  it('says nothing is newer when nothing is', async () => {
    const { serverOf } = worldWithServer();

    expect((await ask({ project: PROJECT, place: PLACE }, serverOf())).body.newer).toBeNull();
  });

  it('does not exist while the flag is off', async () => {
    const { serverOf } = worldWithServer();

    expect((await ask({ project: PROJECT, place: PLACE }, { ...serverOf(), enabled: false })).status).toBe(404);
  });
});

function worldWithServer() {
  const made = world();

  return { ...made, serverOf: (): CarryServer => ({ enabled: true, hubFor: async () => ({ gh: { ...made.hub, visibility: async () => Visibility.Private }, port: null }), copies: made.copies, saved: async () => null, allowed: async () => true, installUrl: async () => FIX_URL }) };
}
