import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ addresses: ['93.184.216.34'], serviceDb: {} as unknown, userId: 'bea', hub: null as unknown, db: null as unknown as import('$lib/server/cloud/testing/fake-db').FakeDb, vault: new Map<string, string>() }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({ call: { supabase: mocks.db, user: { id: mocks.userId, email: `${mocks.userId}@cliente.com` }, orgId: 'org-1' } })
}));
vi.mock('node:dns/promises', () => ({ lookup: async () => mocks.addresses.map((address) => ({ address, family: 4 })) }));
vi.mock('$lib/server/site-edit/pinned-fetch', () => ({ pinnedFetch: (url: URL, init: RequestInit & { pin?: string }) => fetch(url, { ...init, headers: { ...(init.headers as object), 'x-pinned-to': init.pin ?? '' } }) }));
vi.mock('$lib/server/site-edit/live-hub', () => ({ hubForOrg: async () => mocks.hub }));
vi.mock('$lib/server/cloud-vm/config', () => ({ cloudSecret: () => 'secret' }));
vi.mock('$lib/server/cloud-env/service-db', () => ({ envDb: () => mocks.serviceDb }));
vi.mock('$lib/server/cloud-env/store', () => ({
  listEnv: async () => [...mocks.vault.keys()].map((key) => ({ key, updatedAt: '' })),
  envOf: async () => Object.fromEntries(mocks.vault),
  putEnv: async (_db: unknown, _scope: unknown, vars: { key: string; value: string }[]) => {
    vars.forEach(({ key, value }) => mocks.vault.set(key, value));

    return { count: vars.length };
  }
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { github } from '$lib/server/cloud-vm/github';
import { fakeGithub } from '$lib/server/site-edit/fake-github';
import { GET as listCollections, POST as createEntry } from './collections/+server';
import { DELETE as deleteEntry, GET as readEntry, PUT as writeEntry } from './collections/entry/+server';
import { POST as publish } from './publish/+server';

const ORIGIN = 'https://cliente.com';
const REPO = 'acme/site';
const CONFIG = `const blog = defineCollection({ loader: glob({ pattern: '**/*.md', base: './src/content/blog' }), schema: z.object({ title: z.string(), pubDate: z.coerce.date(), draft: z.boolean().default(false) }) }); export const collections = { blog };`;
const HELLO = '---\ntitle: Hello\npubDate: 2024-01-02\ndraft: false\n---\n\nBody\n';
const SITE = { 'src/content.config.ts': CONFIG, 'src/content/blog/hello.md': HELLO, 'package.json': '{"name":"x"}' };
const HELLO_PATH = 'src/content/blog/hello.md';
const keeper = { current: async () => 'token', renew: async () => 'token' };

const TABLES = () => ({
  orgs_members: [
    { org_id: 'org-1', user_id: 'bea', role: 'content_editor' },
    { org_id: 'org-1', user_id: 'vic', role: 'viewer' }
  ],
  org_sites: [{ org_id: 'org-1', origin: ORIGIN, repo: REPO, branch: 'main' }],
  profiles: [{ id: 'bea', name: 'Cleo Client' }],
  site_drafts: [],
  site_entry_drafts: [],
  site_schedules: [],
  team_projects: []
});

const as = (userId: string) => void (mocks.userId = userId);
const call = (handler: unknown, init: { method?: string; body?: Record<string, unknown>; query?: string } = {}) =>
  (handler as (event: unknown) => Promise<Response>)({ request: new Request('https://oh.feega.app', { method: init.method ?? 'GET', body: init.body ? JSON.stringify({ origin: ORIGIN, ...init.body }) : undefined }), url: new URL(`https://oh.feega.app/x?origin=${encodeURIComponent(ORIGIN)}${init.query ?? ''}`) });
const connect = (files: Record<string, string> = SITE) => {
  const remote = fakeGithub(files);
  mocks.hub = github(keeper, { send: remote.send });

  return remote;
};
const patched = (remote: ReturnType<typeof fakeGithub>) => remote.requests.some((line) => line.startsWith('PATCH'));
const save = (path: string, text: string) => call(writeEntry, { method: 'PUT', body: { path, text } });

beforeEach(() => {
  mocks.userId = 'bea';
  mocks.addresses = ['93.184.216.34'];
  mocks.hub = null;
  mocks.vault.clear();
  mocks.serviceDb = fakeDb({ team_projects: [] });
  mocks.db = fakeDb(TABLES(), { unique: { site_entry_drafts: ['org_id', 'origin', 'path'] } });
  vi.unstubAllGlobals();
});

describe('markdown collections in Studio', () => {
  it('lists the collections found in the repository with their entries', async () => {
    connect();

    const body = await (await call(listCollections)).json();

    expect(body.collections).toHaveLength(1);
    expect(body.collections[0]).toMatchObject({ name: 'blog', dir: 'src/content/blog' });
    expect(body.collections[0].entries).toEqual([{ path: HELLO_PATH, slug: 'hello', title: 'Hello', date: '2024-01-02', draft: false, locale: null }]);
  });

  it('keeps an edit as a draft and does not touch the repository', async () => {
    const remote = connect();

    expect((await save(HELLO_PATH, HELLO.replace('Hello', 'Changed'))).status).toBe(200);

    expect(mocks.db.tables.site_entry_drafts).toHaveLength(1);
    expect(patched(remote)).toBe(false);
    expect((await (await call(readEntry, { query: `&path=${HELLO_PATH}` })).json()).text).toContain('title: Changed');
    expect((await (await call(listCollections)).json()).collections[0].entries[0].title).toBe('Changed');
  });

  it('refuses to write a file that is not in a collection', async () => {
    connect();

    expect((await save('package.json', '{}')).status).toBe(400);
    expect((await save('src/content/blog/../../../x.md', 'x')).status).toBe(400);
    expect(mocks.db.tables.site_entry_drafts).toHaveLength(0);
  });

  it('commits the edit, a new post and a delete together on Publish', async () => {
    const remote = connect();
    await save(HELLO_PATH, HELLO.replace('Hello', 'Changed'));
    const made = await (await call(createEntry, { method: 'POST', body: { collection: 'src/content/blog', title: 'Fresh post' } })).json();
    expect(made.path).toBe('src/content/blog/fresh-post.md');

    const out = await call(publish, { method: 'POST', body: {} });

    expect(out.status).toBe(200);
    const files = remote.filesAt(remote.head());
    expect(files[HELLO_PATH]).toContain('title: Changed');
    expect(files['src/content/blog/fresh-post.md']).toContain('title: Fresh post');
    expect(mocks.db.tables.site_entry_drafts).toHaveLength(0);
  });

  it('commits a delete only on Publish', async () => {
    const remote = connect();

    expect((await call(deleteEntry, { method: 'DELETE', body: { path: HELLO_PATH } })).status).toBe(200);
    expect(remote.filesAt(remote.head())[HELLO_PATH]).toBeDefined();
    expect((await (await call(listCollections)).json()).collections[0].entries).toEqual([]);

    await call(publish, { method: 'POST', body: {} });

    expect(remote.filesAt(remote.head())[HELLO_PATH]).toBeUndefined();
  });

  it('forgets a post that was created and deleted before Publish', async () => {
    const remote = connect();
    const made = await (await call(createEntry, { method: 'POST', body: { collection: 'src/content/blog', title: 'Gone' } })).json();

    await call(deleteEntry, { method: 'DELETE', body: { path: made.path } });

    expect(mocks.db.tables.site_entry_drafts).toHaveLength(0);
    expect(patched(remote)).toBe(false);
  });

  it('keeps people without Studio access out', async () => {
    connect();
    as('vic');

    expect((await call(listCollections)).status).toBe(403);
  });
});
