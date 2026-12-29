import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memorySaved } from '$lib/server/cloud-sandbox/autosave';
import { memoryCopies } from '$lib/server/cloud-sandbox/copy';
import { githubWrite } from '$lib/server/cloud-sandbox/github-write';
import { ProviderKind } from '$lib/server/cloud-sandbox/provider';
import { SandboxState } from '$lib/server/cloud-sandbox/states';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { shaOf } from '$lib/server/web-boards/work-files';
import { writableGithub } from '$lib/server/web-boards/writable-github';
import { EditKind, diffSheets, type Sheet } from '$lib/web-boards/edits';
import type { SavedBoard } from '$lib/web-boards/types';
import { ItemKind, type Placement } from '../../../../../packages/boards/src/model';

const PROJECT = '11111111-1111-1111-1111-111111111111';
const ORIGIN = 'https://oh.feega.app';
const DIR = '.feega/boards/launch';
const NOW = Date.UTC(2026, 11, 29);

const world = vi.hoisted(() => ({ role: 'developer' as string, unpaid: false, deps: null as unknown, user: 'u1' }));

vi.mock('$env/dynamic/private', async () => {
  const { generateKeyPairSync: make } = await import('node:crypto');
  const { privateKey } = make('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });

  return { env: { GITHUB_APP_ID: '1', GITHUB_APP_PRIVATE_KEY: privateKey, GITHUB_APP_SLUG: 'feega' } };
});
vi.mock('$lib/server/cloud-vm/config', () => ({ cloudSecret: () => 'secret', githubApp: () => null, realtimeOf: () => ({ url: '', key: '' }), roomJwtSecret: () => undefined }));
vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async () => [{ org: { id: 'org-1' }, role: world.role }] }));
vi.mock('$lib/server/github-account/team-live', () => ({ liveTeamDeps: () => ({}), teamInstallationIds: async () => [77] }));
vi.mock('$lib/server/cloud-sandbox/deps', () => ({ sandboxDeps: () => world.deps }));
vi.mock('$lib/server/cloud-sandbox/edit-gate', () => ({ refusalOf: async () => (world.unpaid ? Response.json({ error: 'read_only' }, { status: 403 }) : null) }));
vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({
    call: {
      user: { id: world.user },
      orgId: 'org-1',
      apiKey: null,
      supabase: fakeDb({ team_projects: [{ id: PROJECT, org_id: 'org-1', name: 'Shop', repo: 'acme/shop', branch: 'main' }], orgs_members: [{ org_id: 'org-1', user_id: world.user, role: world.role }] })
    }
  })
}));

import { GET as list, POST as create } from './+server';
import { GET as open, PUT as save } from './[board]/+server';

const note = (id: string, over: Partial<Placement> = {}): Placement => ({ id, kind: ItemKind.Text, x: 0, y: 0, w: 280, h: 60, author: null, source: `${id}.txt`, ...over });
const layout = (items: Placement[], title = 'Launch') => JSON.stringify({ title, items });
const version = (text: string | Buffer) => shaOf(Buffer.from(text));
const packed = (...texts: (string | Buffer)[]) => Object.fromEntries(texts.map((text) => [version(text), Buffer.from(text).toString('base64')]));

const FILES = { [`${DIR}/board.json`]: layout([note('a'), note('b', { x: 400 })]), [`${DIR}/a.txt`]: 'one', [`${DIR}/b.txt`]: 'two', 'src/app.ts': 'code' };

let github: ReturnType<typeof writableGithub>;
let saved: ReturnType<typeof memorySaved>;
let copies: ReturnType<typeof memoryCopies>;
let row: Record<string, unknown> | null;
let shared: string | null;
let clock = NOW;
let users = 0;

const serve = (isPrivate = true) => {
  github = writableGithub(FILES, isPrivate);
  vi.stubGlobal('fetch', github.send);
  saved = memorySaved();
  copies = memoryCopies(() => clock);
  row = null;
  shared = null;
  const gh = githubWrite({ token: async () => 't', send: github.send });
  world.deps = { saved, copies, github: async () => gh, env: {}, nowMs: () => ++clock, store: { byProject: async () => row }, shares: { hosting: async () => shared } };
};

type Sent = { method?: string; body?: unknown; origin?: string | null; type?: string };

const call = async (handler: unknown, path: string, params: Record<string, string>, { method = 'GET', body, origin = ORIGIN, type = 'application/json' }: Sent = {}): Promise<Response> => {
  const url = new URL(`${ORIGIN}/api/cloud/boards${path}?project=${PROJECT}`);
  const request = new Request(url, { method, headers: { 'content-type': type }, ...(body !== undefined && { body: JSON.stringify(body) }) });
  const headers = { get: (name: string) => (name === 'origin' ? origin : request.headers.get(name)) };
  const event = { url, params, request: { method, headers, json: () => request.json() }, cookies: { get: () => undefined }, locals: { safeGetSession: async () => ({ user: { id: world.user }, session: { access_token: 't' } }), db: async () => ({}) } };

  return (handler as (e: unknown) => Promise<Response>)(event);
};

const opened = async () => (await call(open, '/launch', { board: 'launch' })).json();
const wordsOf = async (): Promise<Record<string, string>> => Object.fromEntries((await opened()).board.items.map((one: { id: string; content: string }) => [one.id, one.content]));

const sheetNow = async (): Promise<Sheet> => {
  const { board, editing } = await opened();

  return { title: board.title, items: board.items.map(({ content: _content, ...item }: Placement & { content: string }) => item), versions: editing.versions };
};

const put = (body: unknown, sent: Sent = {}, board = 'launch') => call(save, `/${board}`, { board }, { method: 'PUT', body, ...sent });

const rewritten = (sheet: Sheet, id: string, text: string) => ({ edits: diffSheets(sheet, { ...sheet, versions: { ...sheet.versions, [id]: version(text) } }), contents: packed(text), have: sheet.versions });
const adding = (item: object, content: string | Buffer) => ({ edits: { items: [{ kind: EditKind.Add, item, content: version(content) }] }, contents: packed(content), have: {} });

beforeEach(() => {
  Object.assign(world, { role: 'developer', unpaid: false, user: `user-${users++}` });
  serve();
});

afterEach(() => {
  github.hub.discard();
  vi.unstubAllGlobals();
});

describe('a saved edit', () => {
  it('is what the board shows next, and never on the default branch', async () => {
    const before = github.hub.head();
    const response = await put(rewritten(await sheetNow(), 'a', 'new words'));

    expect(response.status).toBe(200);
    expect((await wordsOf()).a).toBe('new words');
    expect(github.hub.head()).toBe(before);
    expect(github.hub.branches()).toEqual(['main']);
  });

  it('stays out of a public repository', async () => {
    github.hub.discard();
    serve(false);
    await put(rewritten(await sheetNow(), 'a', 'new words'));

    expect((await wordsOf()).a).toBe('new words');
    expect(github.asked.filter((one) => !one.startsWith('GET') && !one.includes('/app/'))).toEqual([]);
  });

  it('keeps other work Cloud saved before', async () => {
    const base = github.hub.head();
    const mine = await github.hub.commit('', { message: 'x', parent: base, tree: await github.hub.tree('', await github.hub.baseTree('', base), [{ path: 'src/app.ts', mode: '100644', type: 'blob', sha: await github.hub.blob('', Buffer.from('edited').toString('base64')) }]) });
    await github.hub.moveRef('', 'refs/feega/autosave/shop-11111111', mine);
    await saved.put(PROJECT, { orgId: 'org-1', baseSha: base, ref: 'refs/feega/autosave/shop-11111111', lastSha: mine, held: [], lastError: null, autosave: { seenTree: 't', savedTree: 't', changedAtMs: 1, savedAtMs: 1, dirtySinceMs: null, failures: 0, retryAtMs: 0 } });

    await put(rewritten(await sheetNow(), 'a', 'new words'));

    const tip = (await saved.get(PROJECT))!.lastSha as string;
    expect(github.hub.show(tip, 'src/app.ts')?.toString()).toBe('edited');
    expect(github.hub.show(tip, `${DIR}/a.txt`)?.toString()).toBe('new words');
  });
});

describe('two people', () => {
  it('both keep what they wrote in the same text', async () => {
    const start = await sheetNow();
    await put(rewritten(start, 'a', 'theirs'));
    const reply = (await (await put(rewritten(start, 'a', 'mine'))).json()) as SavedBoard;
    const words = await wordsOf();

    expect(words.a).toBe('mine');
    expect(words[reply.conflicts[0].copy!]).toBe('theirs');
    expect(reply.contents[reply.conflicts[0].copy!]).toBe('theirs');
  });

  it('keep both at the very same time', async () => {
    const start = await sheetNow();
    const statuses = await Promise.all([put(rewritten(start, 'a', 'theirs')), put(rewritten(start, 'b', 'mine'))]);

    expect(statuses.map((one) => one.status)).toEqual([200, 200]);
    expect(await wordsOf()).toEqual({ a: 'theirs', b: 'mine' });
  });

  it.each([true, false])('keep a change pushed to GitHub meanwhile, private %s', async (isPrivate) => {
    github.hub.discard();
    serve(isPrivate);
    const start = await sheetNow();
    await put(rewritten(start, 'a', 'mine'));
    github.hub.push({ [`${DIR}/a.txt`]: 'pushed', [`${DIR}/b.txt`]: 'also pushed' });
    const words = await wordsOf();

    expect(words.a).toBe('mine');
    expect(words.b).toBe('also pushed');
    expect(Object.values(words)).toContain('pushed');

    await put(rewritten(await sheetNow(), 'b', 'last'));
    expect(Object.values(await wordsOf()).sort()).toEqual(['last', 'mine', 'pushed']);
  });
});

describe('a save is refused', () => {
  const refused = async (response: Promise<Response>, status: number, error?: string) => {
    const got = await response;

    expect(got.status).toBe(status);
    error && expect((await got.json()).error).toBe(error);
    expect(await saved.get(PROJECT).then((now) => now?.lastSha ?? null)).toBeNull();
  };

  it.each(['viewer', 'content_editor'])('from a %s', async (role) => {
    const asked = rewritten(await sheetNow(), 'a', 'x');
    world.role = role;
    await refused(put(asked), 403);
  });

  it('from someone who lost the right after an earlier save went through', async () => {
    expect((await put(rewritten(await sheetNow(), 'a', 'while allowed'))).status).toBe(200);
    const late = rewritten(await sheetNow(), 'a', 'too late');
    world.role = 'viewer';

    expect((await put(late)).status).toBe(403);
    expect((await wordsOf()).a).toBe('while allowed');
  });

  it('from a member without a paid seat', async () => {
    world.unpaid = true;
    await refused(put(rewritten(await sheetNow(), 'a', 'x')), 403, 'read_only');
  });

  it.each([null, 'https://evil.test'])('from the site %s', async (origin) => {
    await refused(put(rewritten(await sheetNow(), 'a', 'x'), { origin }), 403);
  });

  it('as a form', async () => {
    await refused(put(rewritten(await sheetNow(), 'a', 'x'), { type: 'text/plain' }), 403);
  });

  it.each([SandboxState.Running, SandboxState.Creating])('while Cloud is %s', async (state) => {
    const asked = rewritten(await sheetNow(), 'a', 'x');
    row = { state, provider: ProviderKind.Vercel };
    await refused(put(asked), 409, 'open_in_cloud');
    expect((await opened()).editing).toEqual({ how: 'in-cloud' });
  });

  it('while somebody shares the project from a computer', async () => {
    const asked = rewritten(await sheetNow(), 'a', 'x');
    shared = 'sid';
    await refused(put(asked), 409, 'open_in_cloud');
  });

  it('when the content is not the one it claims', async () => {
    const asked = rewritten(await sheetNow(), 'a', 'x');
    await refused(put({ ...asked, contents: { [version('x')]: Buffer.from('y').toString('base64') } }), 422);
  });

  it('when it holds a key', async () => {
    const response = await put(rewritten(await sheetNow(), 'a', `ghp_${'a'.repeat(36)}`));

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: 'secret', item: 'a' });
  });

  it.each(['../x', 'A', '.env', 'a/b', ''])('for an item called "%s"', async (id) => {
    await refused(put(adding({ ...note('c'), id }, 'x')), 422);
  });

  it.each(['..', '../launch', 'nope'])('for a board called %s', async (board) => {
    await refused(put(rewritten(await sheetNow(), 'a', 'x'), {}, board), 404);
  });

  it.each([
    ['a drawing with code', '<svg xmlns="http://www.w3.org/2000/svg"/>', 422],
    ['a page', '<html></html>', 422],
    ['too many bytes', Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(3 * 1024 * 1024)]), 413]
  ])('for an image that is %s', async (_name, content, status) => {
    await refused(put(adding(note('pic', { kind: ItemKind.Image, source: 'pic.png' }), content)), status);
  });

  it('for a place that is not a number', async () => {
    await refused(put({ edits: { items: [{ kind: EditKind.Change, id: 'a', now: { x: 1e12 } }] }, contents: {}, have: {} }), 422);
  });

  it('when it rewrites a drawn frame', async () => {
    const frame = note('hero', { kind: ItemKind.Frame, source: 'hero.tsx' });
    await put(adding(frame, 'export default 1'));
    const response = await put({ edits: { items: [{ kind: EditKind.Change, id: 'hero', now: {}, content: { was: version('export default 1'), now: version('bad') }, item: frame }] }, contents: packed('bad'), have: {} });

    expect(response.status).toBe(422);
  });

  it('after too many in a minute', async () => {
    const asked = { edits: { items: [] }, contents: {}, have: {} };
    const statuses = [];
    for (let at = 0; at < 31; at++) {
      statuses.push((await put(asked, {}, 'nope')).status);
    }

    expect(statuses.at(-1)).toBe(429);
  });
});

it('writes an item only inside its own board, whatever path it asks for', async () => {
  const response = await put(adding({ ...note('c'), source: '../../../src/app.ts' }, 'x'));
  const tip = (await saved.get(PROJECT))!.lastSha as string;

  expect(response.status).toBe(200);
  expect(github.hub.show(tip, 'src/app.ts')?.toString()).toBe('code');
  expect(github.hub.show(tip, `${DIR}/c.txt`)?.toString()).toBe('x');
});

it('names an image after what it is', async () => {
  const png = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.from('data')]);
  const reply = (await (await put(adding(note('pic', { kind: ItemKind.Image, source: 'pic.svg' }), png))).json()) as SavedBoard;

  expect(reply.items.find((one) => one.id === 'pic')?.source).toBe('pic.png');
});

it('creates a board beside the others', async () => {
  const made = await (await call(create, '', {}, { method: 'POST', body: { title: 'Launch' } })).json();
  const { boards } = await (await call(list, '', {})).json();

  expect(made).toEqual({ id: 'launch-2' });
  expect(boards.map((one: { id: string }) => one.id).sort()).toEqual(['launch', 'launch-2']);
});

it('remembers what changed for a sleeping machine', async () => {
  await put(rewritten(await sheetNow(), 'a', 'first'));
  await put(rewritten(await sheetNow(), 'a', 'second'));

  expect((await saved.get(PROJECT))!.web![`${DIR}/a.txt`]).toBe(version('one'));
});
