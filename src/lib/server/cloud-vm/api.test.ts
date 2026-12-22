import { describe, expect, it } from 'vitest';
import { cloudApi, SignIn, type CloudCall, type ComputerSeat, type Hub, type RoomSeat } from './api';
import { previewStoreOf } from './previews';
import { memoryBucket } from './memory-bucket';
import { roomOfCode, tokenExpiry } from './signed';
import { GitHubStatus, Readability } from './github';
import { GithubRefusal } from '$lib/server/cloud-sandbox/save-out';

const SECRET = 's';
const HTTP_OK = 200;
const APP = { clientId: 'id', secret: 'shh', slug: 'feega' };
const REALTIME = { url: 'https://db.example', key: 'anon' };

function hubReading(readable: string[], otherwise = Readability.Unreadable): Hub {
  return {
    canRead: async (repo: string) => (readable.includes(repo) ? Readability.Readable : otherwise),
    repos: async () => [],
    branches: async () => ['main', 'dev'],
    tarball: async () => new Response('tar').body,
    headOf: async () => 'abc123',
    pullRequest: async () => 'https://github.com/ada/site/pull/1'
  } as unknown as Hub;
}

function callOf(overrides: Partial<CloudCall> = {}): CloudCall {
  return {
    userId: 'u1',
    secret: SECRET,
    app: APP,
    login: 'ada',
    avatar: '',
    hub: hubReading(['ada/site']),
    realtime: REALTIME,
    sessionToken: 'session-jwt',
    gate: gateOf().gate,
    store: previewStoreOf(memoryBucket().bucket),
    clientPreview: async () => true,
    send: async () => new Response('public tar'),
    log: () => undefined,
    ...overrides
  };
}

function gateOf() {
  const seats: RoomSeat[] = [];

  return { seats, gate: { admit: async (seat: RoomSeat) => void seats.push(seat) } };
}

function computerSeatOf(overrides: Partial<ComputerSeat> = {}) {
  const { seats, gate } = gateOf();
  const seat: ComputerSeat = { secret: SECRET, realtime: REALTIME, gate, mint: async (userId, until) => `minted:${userId}:${until}`, ...overrides };

  return { seats, seat };
}

const at = (path: string) => new URL(`https://oh.feega.app${path}`);

describe('me', () => {
  it('says signed in with the GitHub login and the install link', async () => {
    expect(await (await cloudApi.me(callOf())).json()).toEqual({ signIn: SignIn.SignedIn, login: 'ada', avatar: '', installUrl: 'https://github.com/apps/feega/installations/new', clientPreview: true });
  });

  it('says signed out without a grant, and unavailable without a GitHub App', async () => {
    expect(await (await cloudApi.me(callOf({ hub: null }))).json()).toEqual({ signIn: SignIn.SignedOut, clientPreview: true });
    expect(await (await cloudApi.me(callOf({ hub: null, app: null, clientPreview: async () => false }))).json()).toEqual({ signIn: SignIn.Unavailable, clientPreview: false });
  });
});

describe('access', () => {
  it('gives the install link even when repos are already granted', async () => {
    const hub = { ...hubReading([]), repos: async () => [{ name: 'ada/site' }] } as unknown as Hub;
    const answer = await (await cloudApi.access(callOf({ hub }))).json();

    expect(answer).toMatchObject({ needsInstall: false, installUrl: 'https://github.com/apps/feega/installations/new' });
  });
});

describe('room', () => {
  it('admits a reader to the private channel of the repo and ref and lets them join with their session', async () => {
    const { seats, gate } = gateOf();
    const answer = await (await cloudApi.room(callOf({ gate }), at('/api/cloud/room?repo=ada/site&ref=main'))).json();

    expect(answer).toMatchObject({ name: 'ada', role: 'editor', realtime: REALTIME, token: 'session-jwt' });
    expect(answer.channel).toMatch(/^cloud-room:/);
    expect(answer.id).toHaveLength(12);
    expect(seats).toEqual([expect.objectContaining({ room: answer.channel, userId: 'u1' })]);
    expect(seats[0].until).toBeGreaterThan(Date.now());
  });

  it('names the editor by their Feega profile and shows its picture', async () => {
    const who = async () => ({ name: 'Ada Lovelace', avatar: 'https://s.co/a.webp' });
    const answer = await (await cloudApi.room(callOf({ who }), at('/api/cloud/room?repo=ada/site&ref=main'))).json();

    expect(answer).toMatchObject({ name: 'Ada Lovelace', avatar: 'https://s.co/a.webp' });
  });

  it('tells a signed in Feega user without a GitHub grant to connect GitHub, not to sign in', async () => {
    const response = await cloudApi.room(callOf({ hub: null, gate: gateOf().gate }), at('/api/cloud/room?repo=ada/site'));

    expect(await response.text()).toBe('connect GitHub to join this session');
  });

  it('refuses and admits no one without a GitHub grant, or who cannot read the repo', async () => {
    const { seats, gate } = gateOf();

    expect((await cloudApi.room(callOf({ hub: null, gate }), at('/api/cloud/room?repo=ada/site'))).status).toBe(401);
    expect((await cloudApi.room(callOf({ gate }), at('/api/cloud/room?repo=eve/secret'))).status).toBe(403);
    expect(seats).toEqual([]);
  });

  it('answers 503 while GitHub is down, and asks again on the retry', async () => {
    const down = callOf({ userId: 'u-down', hub: hubReading([], Readability.Unavailable) });
    const refused = await cloudApi.room(down, at('/api/cloud/room?repo=ada/site'));

    expect(refused.status).toBe(503);
    expect(await refused.text()).toBe('GitHub is not responding, retry');
    expect((await cloudApi.room({ ...down, hub: hubReading(['ada/site']) }, at('/api/cloud/room?repo=ada/site'))).status).toBe(200);
  });

  it('admits the computer of a connect code to the editors channel under its own seat and token', async () => {
    const code = await (await cloudApi.connect(callOf(), at('/api/cloud/connect?repo=ada/site&ref=main'))).json();
    const editor = await (await cloudApi.room(callOf(), at('/api/cloud/room?repo=ada/site&ref=main'))).json();
    const { seats, seat } = computerSeatOf();
    const computer = await (await cloudApi.computerRoom(seat, at(`/api/cloud/room?code=${code.code}&name=ada's mac`))).json();

    expect(roomOfCode(code.code, SECRET)).toEqual({ repo: 'ada/site', ref: 'main' });
    expect(computer).toMatchObject({ channel: editor.channel, id: editor.id, name: "ada's mac", role: 'computer', repo: 'ada/site', ref: 'main' });
    expect(seats).toEqual([expect.objectContaining({ room: editor.channel })]);
    expect(computer.token).toBe(`minted:${seats[0].userId}:${seats[0].until}`);
  });

  it('refuses a forged connect code', async () => {
    const { seats, seat } = computerSeatOf();

    expect((await cloudApi.computerRoom(seat, at('/api/cloud/room?code=junk'))).status).toBe(403);
    expect(seats).toEqual([]);
  });

  it('cannot seat a computer when no Realtime token can be minted', async () => {
    const code = await (await cloudApi.connect(callOf(), at('/api/cloud/connect?repo=ada/site&ref=main'))).json();
    const { seats, seat } = computerSeatOf({ mint: null });

    expect((await cloudApi.computerRoom(seat, at(`/api/cloud/room?code=${code.code}`))).status).toBe(503);
    expect(seats).toEqual([]);
  });
});

describe('repo', () => {
  it('streams a public tarball when there is no grant, with no base commit', async () => {
    const response = await cloudApi.repo(callOf({ hub: null }), at('/api/cloud/repo?repo=ada/site'));

    expect(response.status).toBe(HTTP_OK);
    expect(response.headers.get('x-feega-commit')).toBe('');
    expect(await response.text()).toBe('public tar');
  });

  it('streams through the grant with the base commit', async () => {
    const response = await cloudApi.repo(callOf(), at('/api/cloud/repo?repo=ada/site&ref=main'));

    expect(response.headers.get('x-feega-commit')).toBe('abc123');
    expect(await response.text()).toBe('tar');
  });

  it('asks to connect GitHub when there is no grant and the repo is not public', async () => {
    const hidden = callOf({ hub: null, send: async () => new Response('', { status: 404 }) });

    const response = await cloudApi.repo(hidden, at('/api/cloud/repo?repo=ada/private'));

    expect(response.status).toBe(401);
    expect(await response.text()).toBe('Connect GitHub to open this repo');
  });

  it('asks to connect GitHub when GitHub answers 404 for the repo through the grant', async () => {
    const hub = { ...hubReading([]), tarball: async () => Promise.reject(new GitHubStatus(404, 'GitHub GET /repos/ada/private/tarball/HEAD: 404')) } as unknown as Hub;

    const response = await cloudApi.repo(callOf({ hub }), at('/api/cloud/repo?repo=ada/private'));

    expect(response.status).toBe(401);
    expect(await response.text()).toBe('Connect GitHub to open this repo');
  });

  it('still throws any other GitHub failure', async () => {
    const down = callOf({ hub: null, send: async () => new Response('', { status: 500 }) });

    await expect(cloudApi.repo(down, at('/api/cloud/repo?repo=ada/site'))).rejects.toThrow('GitHub answered 500');
  });

  it('refuses a name that is not owner/name', async () => {
    expect((await cloudApi.repo(callOf(), at('/api/cloud/repo?repo=../x'))).status).toBe(400);
  });
});

describe('pull request', () => {
  const body = { repo: 'ada/site', ref: 'main', commit: 'c0', files: { 'a.txt': 'x' }, patch: 'diff' };

  function hubOpening(sent: { id: string }[], failure?: Error): Hub {
    return {
      ...hubReading(['ada/site']),
      pullRequest: async ({ id }: { id: string }) => {
        sent.push({ id });
        if (failure) {
          throw failure;
        }

        return 'https://github.com/ada/site/pull/1';
      }
    } as unknown as Hub;
  }

  it('names the branch after the edit, so a retry finds its own branch', async () => {
    const sent: { id: string }[] = [];
    const hub = hubOpening(sent);

    await cloudApi.pull(callOf({ hub }), at('/api/cloud/pull'), body);
    await cloudApi.pull(callOf({ hub }), at('/api/cloud/pull'), body);
    await cloudApi.pull(callOf({ hub }), at('/api/cloud/pull'), { ...body, files: { 'a.txt': 'y' } });

    expect(sent[0].id).toBe(sent[1].id);
    expect(sent[2].id).not.toBe(sent[0].id);
  });

  it('says plainly when the branch moved, with a way on', async () => {
    const moved = new GitHubStatus(422, 'GitHub PATCH: 422', GithubRefusal.Moved);

    const response = await cloudApi.pull(callOf({ hub: hubOpening([], moved) }), at('/api/cloud/pull'), body);

    expect(response.status).toBe(409);
    expect(await response.text()).toMatch(/changed on GitHub.*merge it/);
  });
});

describe('previews', () => {
  it('hands out direct uploads, then publishes a signed link once they landed, and only its owner revokes it', async () => {
    const { bucket, upload } = memoryBucket();
    const call = callOf({ store: previewStoreOf(bucket) });
    const html = new TextEncoder().encode('<p>hi</p>');
    const begun = await (await cloudApi.publishPreview(call, at('/api/cloud/previews'), { repo: 'ada/site', days: 7, sizes: { 'index.html': html.byteLength } })).json();
    begun.uploads.forEach(({ url }: { url: string }) => upload(url, html));

    expect((await cloudApi.finishPreview(callOf({ userId: 'u2', store: call.store }), at('/api/cloud/previews/finish'), { id: begun.id })).status).toBe(400);
    const { id, url } = await (await cloudApi.finishPreview(call, at('/api/cloud/previews/finish'), { id: begun.id })).json();
    const link = new URL(url);

    expect(link.pathname).toBe(`/p/${id}`);
    expect(tokenExpiry(id, link.searchParams.get('t'), SECRET)).not.toBeNull();
    expect((await cloudApi.revokePreview(callOf({ userId: 'u2', store: call.store }), at(`/api/cloud/previews?id=${id}`))).status).toBe(404);
    expect((await cloudApi.revokePreview(call, at(`/api/cloud/previews?id=${id}`))).status).toBe(HTTP_OK);
  });

  it('refuses a build of a repo the caller cannot read', async () => {
    const sizes = { 'index.html': 1 };

    expect((await cloudApi.publishPreview(callOf(), at('/api/cloud/previews'), { repo: 'eve/secret', days: 7, sizes })).status).toBe(403);
  });

  it('refuses a client link without Feega Cloud and keeps revoking', async () => {
    const call = callOf({ clientPreview: async () => false });
    const refused = await cloudApi.publishPreview(call, at('/api/cloud/previews'), { repo: 'ada/site', days: 7, sizes: { 'index.html': 1 } });

    expect(refused.status).toBe(403);
    expect(await refused.text()).toMatch(/Feega Cloud/);
    expect((await cloudApi.finishPreview(call, at('/api/cloud/previews/finish'), { id: 'x' })).status).toBe(403);
    expect((await cloudApi.revokePreview(call, at('/api/cloud/previews?id=x'))).status).toBe(404);
  });

  it('refuses a build over the size cap', async () => {
    const sizes = { 'index.html': 51 * 1024 * 1024 };

    expect((await cloudApi.publishPreview(callOf(), at('/api/cloud/previews'), { repo: 'ada/site', days: 7, sizes })).status).toBe(400);
  });
});
