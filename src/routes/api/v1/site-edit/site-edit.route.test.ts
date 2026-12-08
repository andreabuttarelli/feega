import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ signedIn: true, hub: null as unknown, pairings: [] as Record<string, unknown>[] }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.signedIn ? { call: { supabase: fakeDb({ site_pairings: mocks.pairings }), user: { id: 'ada' }, orgId: 'org-1' } } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));
vi.mock('$lib/server/site-edit/live-hub', () => ({ hubFor: async () => mocks.hub }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { github } from '$lib/server/cloud-vm/github';
import { fakeGithub } from '$lib/server/site-edit/fake-github';
import { COMMIT_TRAILER } from '@feega/site-text/service';
import { GET as sources } from './sources/+server';
import { POST as commit } from './commit/+server';

const REPO = 'acme/site';
const ORIGIN = 'https://cliente.com';
const PAIRED = { user_id: 'ada', org_id: 'org-1', origin: ORIGIN, repo: REPO, branch: 'main' };
const SITE = { 'src/Hero.tsx': '<h1>Build faster</h1>\n<p>Welcome</p>', 'src/Other.tsx': '<p>Welcome</p>', 'package.json': '{"name":"x"}' };
const keeper = { current: async () => 'token', renew: async () => 'token' };

function connect(remote: ReturnType<typeof fakeGithub>) {
  mocks.hub = github(keeper, { send: remote.send });
}

const readFrom = (query = `repo=${REPO}&branch=main&origin=${ORIGIN}`) => sources({ request: new Request('https://oh.feega.app'), url: new URL(`https://oh.feega.app/api/v1/site-edit/sources?${query}`) } as never);
const send = (body: Record<string, unknown>) => commit({ request: new Request('https://oh.feega.app', { method: 'POST', body: JSON.stringify({ origin: ORIGIN, ...body }) }) } as never);
const EDIT = { file: 'src/Hero.tsx', before: 'Build faster', after: 'Ship faster', occurrence: 0 };

beforeEach(() => {
  mocks.signedIn = true;
  mocks.hub = null;
  mocks.pairings = [PAIRED];
});

describe('GET /api/v1/site-edit/sources', () => {
  it('answers 401 without credentials', async () => {
    mocks.signedIn = false;

    expect((await readFrom()).status).toBe(401);
  });

  it('answers 403 when GitHub is not connected', async () => {
    expect((await readFrom()).status).toBe(403);
  });

  it('returns the head and the text-bearing files of the branch', async () => {
    const remote = fakeGithub(SITE);
    connect(remote);

    const reply = await readFrom();
    const body = await reply.json();

    expect(reply.status).toBe(200);
    expect(body.head).toBe(remote.head());
    expect(body.files.map((file: { path: string }) => file.path).sort()).toEqual(['src/Hero.tsx', 'src/Other.tsx']);
  });

  it('answers 400 for a malformed repo', async () => {
    connect(fakeGithub(SITE));

    expect((await readFrom('repo=../etc&branch=main')).status).toBe(400);
  });
});

describe('pairing', () => {
  it('refuses to read the sources of a repo not paired with the origin', async () => {
    connect(fakeGithub(SITE));
    mocks.pairings = [];

    const reply = await readFrom();

    expect(reply.status).toBe(403);
    expect((await reply.json()).paired).toBe(false);
  });

  it('refuses to commit to a repo paired with another origin, writing nothing', async () => {
    const remote = fakeGithub(SITE);
    connect(remote);
    mocks.pairings = [{ ...PAIRED, origin: 'https://other.com' }];

    const reply = await send({ repo: REPO, branch: 'main', edits: [EDIT] });

    expect(reply.status).toBe(403);
    expect(remote.requests.some((line) => line.startsWith('PATCH'))).toBe(false);
  });

  it('refuses a pairing that belongs to another user', async () => {
    connect(fakeGithub(SITE));
    mocks.pairings = [{ ...PAIRED, user_id: 'bob' }];

    expect((await send({ repo: REPO, branch: 'main', edits: [EDIT] })).status).toBe(403);
  });
});

describe('POST /api/v1/site-edit/commit', () => {
  it('commits one change with the Feega trailer and moves the branch', async () => {
    const remote = fakeGithub(SITE);
    connect(remote);
    const before = remote.head();

    const reply = await send({ repo: REPO, branch: 'main', edits: [EDIT] });
    const body = await reply.json();

    expect(reply.status).toBe(200);
    expect(remote.head()).toBe(body.sha);
    expect(remote.head()).not.toBe(before);
    expect(remote.filesAt(body.sha)['src/Hero.tsx']).toBe('<h1>Ship faster</h1>\n<p>Welcome</p>');
    expect(remote.messageAt(body.sha)).toContain(COMMIT_TRAILER);
  });

  it('refuses and writes nothing when the literal changed at HEAD', async () => {
    const remote = fakeGithub(SITE);
    connect(remote);
    remote.advance({ ...SITE, 'src/Hero.tsx': '<h1>Build slower</h1>' });
    const moved = remote.head();

    const reply = await send({ repo: REPO, branch: 'main', edits: [EDIT] });

    expect(reply.status).toBe(409);
    expect((await reply.json()).refusal).toBe('moved');
    expect(remote.head()).toBe(moved);
    expect(remote.requests.some((line) => line.startsWith('PATCH'))).toBe(false);
  });

  it('answers 403 when the user cannot push', async () => {
    const remote = fakeGithub(SITE, { push: false });
    connect(remote);

    const reply = await send({ repo: REPO, branch: 'main', edits: [EDIT] });

    expect(reply.status).toBe(403);
    expect(remote.requests.some((line) => line.startsWith('PATCH'))).toBe(false);
  });

  it('answers 400 for an empty edit list', async () => {
    connect(fakeGithub(SITE));

    expect((await send({ repo: REPO, branch: 'main', edits: [] })).status).toBe(400);
  });

  it('answers 401 without credentials', async () => {
    mocks.signedIn = false;

    expect((await send({ repo: REPO, branch: 'main', edits: [EDIT] })).status).toBe(401);
  });
});
