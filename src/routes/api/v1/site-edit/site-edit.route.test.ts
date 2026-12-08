import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ signedIn: true, userId: 'bea', hub: null as unknown, db: null as unknown as import('$lib/server/cloud/testing/fake-db').FakeDb }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.signedIn ? { call: { supabase: mocks.db, user: { id: mocks.userId, email: `${mocks.userId}@cliente.com` }, orgId: 'org-1' } } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));
vi.mock('$lib/server/site-edit/live-hub', () => ({ hubForOrg: async () => mocks.hub }));
vi.mock('$lib/server/cloud-vm/config', () => ({ cloudSecret: () => 'secret' }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { github } from '$lib/server/cloud-vm/github';
import { fakeGithub } from '$lib/server/site-edit/fake-github';
import { COMMIT_TRAILER } from '@feega/site-text/service';
import { GET as sources } from './sources/+server';
import { POST as commit } from './commit/+server';
import { GET as pages } from './pages/+server';
import { GET as pageFields } from './page/+server';
import { GET as sites, PUT as register } from './sites/+server';
import { POST as previewLink } from './preview/+server';

const REPO = 'acme/site';
const ORIGIN = 'https://cliente.com';
const SITE = { 'src/routes/+page.svelte': '<h1>Build faster</h1>\n<p>Welcome</p>', 'src/routes/about/+page.svelte': '<p>Welcome</p>', 'package.json': '{"name":"x"}' };
const keeper = { current: async () => 'token', renew: async () => 'token' };
const EDIT = { file: 'src/routes/+page.svelte', before: 'Build faster', after: 'Ship faster', occurrence: 0 };

const TABLES = () => ({
  orgs_members: [
    { org_id: 'org-1', user_id: 'bea', role: 'client' },
    { org_id: 'org-1', user_id: 'ada', role: 'admin' },
    { org_id: 'org-1', user_id: 'vic', role: 'viewer' },
    { org_id: 'org-2', user_id: 'bea', role: 'client' }
  ],
  org_sites: [
    { org_id: 'org-1', origin: ORIGIN, repo: REPO, branch: 'main' },
    { org_id: 'org-9', origin: 'https://other.com', repo: 'x/y', branch: 'main' }
  ],
  org_github_connections: []
});

function connect(remote: ReturnType<typeof fakeGithub>) {
  mocks.hub = github(keeper, { send: remote.send });
}

const as = (userId: string) => void (mocks.userId = userId);
const get = (handler: (event: never) => Promise<Response>, path: string, query: string) => handler({ request: new Request('https://oh.feega.app'), url: new URL(`https://oh.feega.app/api/v1/site-edit/${path}?${query}`) } as never);
const post = (handler: (event: never) => Promise<Response>, body: Record<string, unknown>) => handler({ request: new Request('https://oh.feega.app', { method: 'POST', body: JSON.stringify({ origin: ORIGIN, ...body }) }) } as never);
const send = (body: Record<string, unknown>) => post(commit as never, body);
const readFrom = (origin = ORIGIN) => get(sources as never, 'sources', `origin=${encodeURIComponent(origin)}`);

const liveSite = (html: string) => vi.stubGlobal('fetch', async (url: string) => (String(url).endsWith('sitemap.xml') ? new Response('', { status: 404 }) : new Response(html, { headers: { 'content-type': 'text/html' } })));

beforeEach(() => {
  mocks.signedIn = true;
  mocks.userId = 'bea';
  mocks.hub = null;
  mocks.db = fakeDb(TABLES(), { unique: { org_sites: ['org_id', 'origin'] } });
  vi.unstubAllGlobals();
});

describe('who may use a site', () => {
  it('answers 401 without credentials', async () => {
    mocks.signedIn = false;

    expect((await readFrom()).status).toBe(401);
  });

  it('answers 403 for a site the team did not register, writing nothing', async () => {
    const remote = fakeGithub(SITE);
    connect(remote);

    const reply = await readFrom('https://other.com');

    expect(reply.status).toBe(403);
    expect((await reply.json()).registered).toBe(false);
    expect(remote.requests).toEqual([]);
  });

  it('answers 403 to a viewer: only clients and the team use Studio', async () => {
    as('vic');
    connect(fakeGithub(SITE));

    expect((await readFrom()).status).toBe(403);
  });

  it('answers 403 to a person outside the org', async () => {
    as('eve');
    connect(fakeGithub(SITE));

    expect((await readFrom()).status).toBe(403);
  });

  it('answers 400 for a malformed origin', async () => {
    expect((await readFrom('not-a-url')).status).toBe(400);
  });

  it('answers 403 when the agency has not connected GitHub', async () => {
    const reply = await readFrom();

    expect(reply.status).toBe(403);
    expect((await reply.json()).error).toContain('agency');
  });
});

describe('GET /api/v1/site-edit/sources', () => {
  it('lets a client read the text-bearing files of the branch of the team repo', async () => {
    const remote = fakeGithub(SITE);
    connect(remote);

    const reply = await readFrom();
    const body = await reply.json();

    expect(reply.status).toBe(200);
    expect(body.head).toBe(remote.head());
    expect(body.files.map((file: { path: string }) => file.path).sort()).toEqual(['src/routes/+page.svelte', 'src/routes/about/+page.svelte']);
  });
});

describe('GET /api/v1/site-edit/pages and /page', () => {
  it('lists the routes found in the repo', async () => {
    connect(fakeGithub(SITE));
    liveSite('');

    const body = await (await get(pages as never, 'pages', `origin=${ORIGIN}`)).json();

    expect(body.pages).toEqual(['/', '/about']);
  });

  it('gives the fields of a page matched to the repo, with a live preview', async () => {
    connect(fakeGithub(SITE));
    liveSite('<html><body><h1>Build faster</h1><p>Welcome</p></body></html>');

    const body = await (await get(pageFields as never, 'page', `origin=${ORIGIN}&route=/`)).json();

    expect(body.preview).toBe('live');
    expect(body.fields.map((field: { text: string; verdict: string }) => [field.text, field.verdict])).toEqual([['Build faster', 'editable'], ['Welcome', 'shared']]);
  });
});

describe('POST /api/v1/site-edit/commit', () => {
  it('commits as the team connection and names the client who edited', async () => {
    const remote = fakeGithub(SITE);
    connect(remote);
    const before = remote.head();

    const reply = await send({ edits: [EDIT] });
    const body = await reply.json();

    expect(reply.status).toBe(200);
    expect(remote.head()).toBe(body.sha);
    expect(remote.head()).not.toBe(before);
    expect(remote.filesAt(body.sha)['src/routes/+page.svelte']).toBe('<h1>Ship faster</h1>\n<p>Welcome</p>');
    expect(remote.messageAt(body.sha)).toContain(COMMIT_TRAILER);
    expect(remote.messageAt(body.sha)).toContain('Feega-Editor: bea <bea@cliente.com>');
  });

  it('refuses and writes nothing when the literal changed at HEAD', async () => {
    const remote = fakeGithub(SITE);
    connect(remote);
    remote.advance({ ...SITE, 'src/routes/+page.svelte': '<h1>Build slower</h1>' });
    const moved = remote.head();

    const reply = await send({ edits: [EDIT] });

    expect(reply.status).toBe(409);
    expect((await reply.json()).refusal).toBe('moved');
    expect(remote.head()).toBe(moved);
    expect(remote.requests.some((line) => line.startsWith('PATCH'))).toBe(false);
  });

  it('answers 403 when the team connection cannot push', async () => {
    const remote = fakeGithub(SITE, { push: false });
    connect(remote);

    expect((await send({ edits: [EDIT] })).status).toBe(403);
    expect(remote.requests.some((line) => line.startsWith('PATCH'))).toBe(false);
  });

  it('answers 403 for an unregistered origin, committing nothing', async () => {
    const remote = fakeGithub(SITE);
    connect(remote);

    expect((await post(commit as never, { origin: 'https://other.com', edits: [EDIT] })).status).toBe(403);
    expect(remote.requests.some((line) => line.startsWith('PATCH'))).toBe(false);
  });

  it('answers 400 for an empty edit list', async () => {
    connect(fakeGithub(SITE));

    expect((await send({ edits: [] })).status).toBe(400);
  });
});

describe('/api/v1/site-edit/sites', () => {
  const put = (body: unknown) => register({ request: new Request('https://oh.feega.app', { method: 'PUT', body: JSON.stringify(body) }) } as never);
  const list = () => sites({ request: new Request('https://oh.feega.app') } as never);

  it('shows a client the sites of their orgs without repository or branch', async () => {
    const body = await (await list()).json();

    expect(body.sites).toEqual([{ origin: ORIGIN, slug: 'cliente.com', orgId: 'org-1' }]);
    expect(body.teams).toEqual([]);
  });

  it('shows an admin the repository and whether GitHub is connected', async () => {
    as('ada');
    mocks.db.tables.org_github_connections = [{ org_id: 'org-1', login: 'agency', github_user_id: 1, avatar_url: '', installation_ids: [] }];

    const body = await (await list()).json();

    expect(body.sites[0]).toMatchObject({ repo: REPO, branch: 'main' });
    expect(body.teams[0].github.login).toBe('agency');
  });

  it('lets an admin register a site and refuses a client', async () => {
    as('ada');
    expect((await put({ origin: 'https://nuovo.com', repo: 'acme/nuovo', branch: 'main' })).status).toBe(200);
    expect(mocks.db.tables.org_sites).toContainEqual(expect.objectContaining({ org_id: 'org-1', origin: 'https://nuovo.com', repo: 'acme/nuovo', created_by: 'ada' }));

    as('bea');
    expect((await put({ origin: 'https://x.com', repo: 'acme/x', branch: 'main' })).status).toBe(403);
  });

  it('rejects an address Feega should not fetch and a malformed repo', async () => {
    as('ada');

    expect((await put({ origin: 'http://169.254.169.254', repo: 'acme/x', branch: 'main' })).status).toBe(400);
    expect((await put({ origin: 'https://x.com', repo: '../x', branch: 'main' })).status).toBe(400);
  });
});

describe('POST /api/v1/site-edit/preview', () => {
  it('gives a short-lived preview link for a registered site only', async () => {
    const ok = await (await post(previewLink as never, { route: '/about' })).json();
    const no = await post(previewLink as never, { origin: 'https://other.com', route: '/' });

    expect(ok.url).toMatch(/^\/studio\/preview\?t=/);
    expect(no.status).toBe(403);
  });
});
