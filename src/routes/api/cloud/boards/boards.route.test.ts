import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { FAKE_TOKEN, fakeGithub, type Seeded } from '$lib/server/web-boards/fake-github';
import { LIMITS } from '$lib/server/web-boards/limits';
import { pictureFileOf } from '../../../../../packages/boards/src/saved-picture';
import { stampFor } from '../../../../../packages/boards/src/saved-picture-store';
import { ItemKind, type Item } from '../../../../../packages/boards/src/model';

const world = vi.hoisted(() => ({ role: 'developer' as string | null, signedIn: true, repo: 'acme/shop' as string | null, installations: [77], project: true }));

const PROJECT = '11111111-1111-1111-1111-111111111111';

vi.mock('$env/dynamic/private', async () => {
  const { generateKeyPairSync: make } = await import('node:crypto');
  const { privateKey } = make('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });

  return { env: { GITHUB_APP_ID: '1', GITHUB_APP_PRIVATE_KEY: privateKey, GITHUB_APP_SLUG: 'feega' } };
});
vi.mock('$lib/server/cloud-vm/config', () => ({ cloudSecret: () => 'secret', githubApp: () => null, realtimeOf: () => ({ url: '', key: '' }), roomJwtSecret: () => undefined }));
vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async () => (world.role ? [{ org: { id: 'org-1' }, role: world.role }] : []) }));
vi.mock('$lib/server/github-account/team-live', () => ({ liveTeamDeps: () => ({}), teamInstallationIds: async (orgId: string) => (orgId === 'org-1' ? world.installations : []) }));
vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({
    call: {
      user: { id: 'u1' },
      orgId: 'org-1',
      apiKey: null,
      supabase: fakeDb({
        team_projects: world.project ? [{ id: PROJECT, org_id: 'org-1', name: 'Shop', repo: world.repo, branch: 'main' }] : [],
        orgs_members: world.role ? [{ org_id: 'org-1', user_id: 'u1', role: world.role }] : []
      })
    }
  })
}));

import { GET as list } from './+server';
import { GET as open } from './[board]/+server';
import { GET as file } from './[board]/files/[item]/+server';
import { GET as source } from './[board]/source/+server';

const frameItem: Item = { id: 'hero', kind: ItemKind.Frame, x: 0, y: 0, w: 800, h: 600, author: null, source: 'hero.tsx', content: "import Button from '../../../src/Button';\nexport default () => <Button />;" };

const layout = (items: object[], title = 'Launch') => JSON.stringify({ title, items });

const placed = ({ content: _content, ...item }: Item) => item;

const note = { id: 'note', kind: 'text', x: 0, y: 700, w: 280, h: 60, author: null, source: 'note.txt' };
const doc = { id: 'brief', kind: 'doc', x: 300, y: 700, w: 420, h: 520, author: null, source: 'brief.md' };
const link = { id: 'ref', kind: 'link', x: 800, y: 700, w: 320, h: 120, author: null, source: 'ref.json' };
const image = { id: 'logo', kind: 'image', x: 800, y: 0, w: 200, h: 200, author: null, source: 'logo.svg' };

const DIR = '.feega/boards/launch';
const picture = `${DIR}/pictures/${pictureFileOf('hero', stampFor(frameItem, ''))}`;

const files = (extra: Record<string, Seeded> = {}): Record<string, Seeded> => ({
  [`${DIR}/board.json`]: layout([placed(frameItem), note, doc, link, image]),
  [`${DIR}/hero.tsx`]: frameItem.content,
  [`${DIR}/note.txt`]: 'Ship on Friday',
  [`${DIR}/brief.md`]: '# Brief\n\n![x](/api/cloud/github/logout) ![y](https://cdn.test/y.png)',
  [`${DIR}/ref.json`]: JSON.stringify({ url: 'https://feega.app', title: 'Feega', domain: 'feega.app', image: '/app/settings' }),
  [`${DIR}/logo.svg`]: '<svg xmlns="http://www.w3.org/2000/svg"/>',
  [picture]: Buffer.from('RIFFwebp'),
  'package.json': '{"dependencies":{"react":"19"}}',
  'src/Button.tsx': "import './button.css';\nimport { label } from './label';\nexport default () => <button>{label}</button>;",
  'src/button.css': 'button { color: red; }',
  'src/label.ts': "export const label = 'Buy';",
  'src/unrelated.ts': 'export const other = 1;',
  '.env': 'TOKEN=abc',
  ...extra
});

let github: ReturnType<typeof fakeGithub>;

const serve = (seeded = files(), options = {}) => {
  github = fakeGithub(seeded, options);
  vi.stubGlobal('fetch', github.send);
};

const call = async (handler: unknown, path: string, params: Record<string, string> = {}, project = PROJECT) => {
  const url = new URL(`https://oh.feega.app/api/cloud/boards${path}?project=${project}`);
  const event = {
    url,
    params,
    request: new Request(url),
    cookies: { get: () => undefined },
    locals: { safeGetSession: async () => (world.signedIn ? { user: { id: 'u1' }, session: { access_token: 't' } } : { user: null, session: null }), db: async () => ({}) }
  };

  return (handler as (e: unknown) => Promise<Response>)(event);
};

const launch = () => call(open, '/launch', { board: 'launch' });
const sources = async () => (await (await call(source, '/launch/source', { board: 'launch' })).json()).files as Record<string, string>;

beforeEach(() => {
  Object.assign(world, { role: 'developer', signedIn: true, repo: 'acme/shop', installations: [77], project: true });
  serve();
});

afterEach(() => vi.unstubAllGlobals());

const ROUTES: [string, () => Promise<Response>][] = [
  ['list', () => call(list, '')],
  ['open', launch],
  ['file', () => call(file, '/launch/files/logo', { board: 'launch', item: 'logo' })],
  ['source', () => call(source, '/launch/source', { board: 'launch' })]
];

describe.each(ROUTES)('the %s route refuses', (_name, route) => {
  const refused = async (status: number) => {
    expect((await route()).status).toBe(status);
    expect(github.asked).toEqual([]);
  };

  it('a person who is signed out', async () => {
    world.signedIn = false;
    await refused(401);
  });

  it('a removed member', async () => {
    world.role = null;
    await refused(403);
  });

  it('a content editor', async () => {
    world.role = 'content_editor';
    await refused(403);
  });

  it('a project the team does not have', async () => {
    world.project = false;
    await refused(404);
  });

  it('a team whose GitHub connection does not cover the project', async () => {
    world.installations = [];
    const response = await route();

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'no_connection' });
  });

  it('a project with no files connected', async () => {
    world.repo = null;
    await refused(409);
  });
});

describe('what a viewer sees', () => {
  it('lists boards with their picture, privately', async () => {
    world.role = 'viewer';
    const response = await call(list, '');
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(body.boards).toEqual([{ id: 'launch', title: 'Launch', count: 5, picture: 'hero' }]);
    expect(body.project).toEqual({ name: 'Shop', edit: null });
  });

  it('offers editing only to someone who can edit', async () => {
    expect((await (await call(list, '')).json()).project.edit).toBe('/app/p/acme--shop?ref=main');
  });

  it('opens a board with its words and saved picture, never the token', async () => {
    const text = await (await launch()).text();
    const { board, shots } = JSON.parse(text);
    const content = Object.fromEntries(board.items.map((one: Item) => [one.id, one.content]));

    expect(text).not.toContain(FAKE_TOKEN);
    expect(content.note).toBe('Ship on Friday');
    expect(content.brief).not.toContain('![x](');
    expect(content.brief).toContain('https://cdn.test/y.png');
    expect(JSON.parse(content.ref).image).toBe('');
    expect(content.logo).toBe(`/api/cloud/boards/launch/files/logo?project=${PROJECT}`);
    expect(shots.hero).toEqual({ picture: `/api/cloud/boards/launch/files/hero?project=${PROJECT}`, older: false });
  });

  it('serves a picture and an image that cannot run as a page', async () => {
    const svg = await call(file, '/launch/files/logo', { board: 'launch', item: 'logo' });
    const webp = await call(file, '/launch/files/hero', { board: 'launch', item: 'hero' });

    expect(svg.headers.get('content-type')).toBe('image/svg+xml');
    expect(svg.headers.get('content-security-policy')).toBe("sandbox; default-src 'none'; style-src 'unsafe-inline'");
    expect(svg.headers.get('x-content-type-options')).toBe('nosniff');
    expect(webp.headers.get('content-type')).toBe('image/webp');
    expect(await webp.text()).toBe('RIFFwebp');
  });

  it('serves only what a frame references', async () => {
    expect(Object.keys(await sources()).sort()).toEqual(['.feega/boards/launch/hero.tsx', 'package.json', 'src/Button.tsx', 'src/button.css', 'src/label.ts']);
  });
});

describe('what a board cannot reach', () => {
  it.each(['../../../.env', '/etc/passwd', '../../../.git/config', '../../../.github/workflows/ci.json'])('an import of %s', async (spec) => {
    serve(files({ [`${DIR}/hero.tsx`]: `import x from '${spec}';`, '.git/config': 'secret', '.github/workflows/ci.json': '{}', 'etc/passwd': 'x' }));

    expect(Object.keys(await sources()).sort()).toEqual(['.feega/boards/launch/hero.tsx', 'package.json']);
  });

  it('a symbolic link, to a file or through a folder', async () => {
    serve(files({ [`${DIR}/hero.tsx`]: "import a from '../../../src/env.ts';\nimport b from '../../../linked/label';", 'src/env.ts': { symlink: '../.env' }, linked: { symlink: 'src' }, [`${DIR}/note.txt`]: { symlink: '../../../.env' } }));
    const { board } = await (await launch()).json();

    expect(Object.keys(await sources()).sort()).toEqual(['.feega/boards/launch/hero.tsx', 'package.json']);
    expect(board.items.find((one: Item) => one.id === 'note').content).toBe('');
  });

  it('a source name that leaves the board folder', async () => {
    serve(files({ [`${DIR}/board.json`]: layout([{ ...note, source: '../../../.env' }]) }));

    expect((await (await launch()).json()).board.items).toEqual([]);
  });

  it.each(['..', '../launch', 'Launch', '.env'])('a board called %s', async (board) => {
    expect((await call(open, '/x', { board })).status).toBe(404);
  });

  it('an item the board does not have', async () => {
    expect((await call(file, '/launch/files/nope', { board: 'launch', item: 'nope' })).status).toBe(404);
    expect((await call(file, '/launch/files/note', { board: 'launch', item: 'note' })).status).toBe(404);
  });

  it.each(['![a](/api/x)', '!![a](/api/x)', '!![](x)[a](/api/x)'])('a picture in a doc that would call this site, written %s', async (markdown) => {
    serve(files({ [`${DIR}/brief.md`]: markdown }));
    const { board } = await (await launch()).json();

    expect(board.items.find((one: Item) => one.id === 'brief').content).not.toMatch(/!\[[^\]]*\]\(\//);
  });

  it('a file that is too large', async () => {
    serve(files({ [`${DIR}/note.txt`]: 'a'.repeat(600 * 1024), [`${DIR}/logo.svg`]: Buffer.alloc(4 * 1024 * 1024) }));
    const { board, tooLarge } = await (await launch()).json();

    expect(tooLarge.sort()).toEqual(['logo', 'note']);
    expect(board.items.find((one: Item) => one.id === 'note').content).toBe('');
    expect((await call(file, '/launch/files/logo', { board: 'launch', item: 'logo' })).status).toBe(413);
  });

  it('more files than one board may read', async () => {
    const many = Object.fromEntries(Array.from({ length: 200 }, (_, at) => [`src/m${at}.ts`, '']));
    serve(files({ ...many, [`${DIR}/hero.tsx`]: Object.keys(many).map((path) => `import '../../../${path}';`).join('\n') }));

    expect(Object.keys(await sources()).length).toBeLessThanOrEqual(100);
  });

  it('reads each component file once and not in a burst', async () => {
    const spec = JSON.stringify({ file: 'src/Button.tsx', export: 'default', variants: [{ name: 'Default', props: {} }] });
    const count = 20;
    const sharedItems = Array.from({ length: count }, (_, at) => ({
      id: `c${at}`,
      kind: ItemKind.Component,
      x: 0,
      y: at * 100,
      w: 200,
      h: 80,
      author: null,
      source: `c${at}.json`
    }));
    const sharedFiles = Object.fromEntries(sharedItems.map((item) => [`${DIR}/${item.source}`, spec]));
    const buttonSha = createHash('sha1').update('src/Button.tsx').digest('hex');

    serve(files({ [`${DIR}/board.json`]: layout(sharedItems), ...sharedFiles }));
    await launch();

    expect(github.asked.filter((path) => path.endsWith(`/git/blobs/${buttonSha}`)).length).toBe(1);

    const distinctItems = Array.from({ length: count }, (_, at) => ({
      id: `d${at}`,
      kind: ItemKind.Component,
      x: 0,
      y: at * 100,
      w: 200,
      h: 80,
      author: null,
      source: `d${at}.json`
    }));
    const distinctFiles = Object.fromEntries(
      distinctItems.flatMap((item, at) => [
        [`${DIR}/${item.source}`, JSON.stringify({ file: `src/d${at}.tsx`, export: 'default', variants: [{ name: 'Default', props: {} }] })],
        [`src/d${at}.tsx`, `export const D${at} = () => null;`]
      ])
    );

    github = fakeGithub(files({ [`${DIR}/board.json`]: layout(distinctItems), ...distinctFiles }));
    let inFlight = 0;
    let maxInFlight = 0;
    const wrapped = (async (input: string | URL | Request) => {
      const url = new URL(String(input));
      const isBlob = url.pathname.includes('/git/blobs/');
      if (isBlob) {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await Promise.resolve();
      }
      try {
        return await github.send(input);
      } finally {
        if (isBlob) {
          inFlight -= 1;
        }
      }
    }) as typeof fetch;
    vi.stubGlobal('fetch', wrapped);

    await launch();

    expect(maxInFlight).toBeLessThanOrEqual(4);
  });

  it('treats component source past the total budget as unknown so existing pictures show as older', async () => {
    const chunk = 'x'.repeat(400 * 1024);
    const items = Array.from({ length: 6 }, (_, at) => ({
      id: `c${at}`,
      kind: ItemKind.Component,
      x: 0,
      y: at * 100,
      w: 200,
      h: 80,
      author: null,
      source: `c${at}.json`
    }));
    const lastSpec = JSON.stringify({ file: 'src/c5.tsx', export: 'default', variants: [{ name: 'Default', props: {} }] });
    const lastItem: Item = { ...items[5], content: lastSpec };
    const lastPicture = `${DIR}/pictures/${pictureFileOf('c5', stampFor(lastItem, ''))}`;
    const seeded: Record<string, Seeded> = {
      [`${DIR}/board.json`]: layout(items),
      [lastPicture]: Buffer.from('RIFFwebp')
    };
    for (let at = 0; at < items.length; at += 1) {
      seeded[`${DIR}/c${at}.json`] = JSON.stringify({ file: `src/c${at}.tsx`, export: 'default', variants: [{ name: 'Default', props: {} }] });
      seeded[`src/c${at}.tsx`] = chunk;
    }
    const lastSha = createHash('sha1').update('src/c5.tsx').digest('hex');

    serve(files(seeded));
    const { shots } = await (await launch()).json();

    expect(github.asked.filter((path) => path.endsWith(`/git/blobs/${lastSha}`)).length).toBe(0);
    expect(shots.c5).toEqual({ picture: `/api/cloud/boards/launch/files/c5?project=${PROJECT}`, older: true });
  });

  it('stops looking up candidate paths once the source file limit is reached', async () => {
    const real = Object.fromEntries(Array.from({ length: LIMITS.sourceFiles }, (_, at) => [`src/r${at}.ts`, '']));
    const extraDirs = Object.fromEntries(Array.from({ length: 30 }, (_, at) => [`src/d${at}/keep.ts`, '']));
    const imports = [...Object.keys(real), ...Array.from({ length: 30 }, (_, at) => `src/d${at}/missing.ts`)];
    serve(files({ ...real, ...extraDirs, [`${DIR}/hero.tsx`]: imports.map((path) => `import '../../../${path}';`).join('\n') }));

    await sources();

    const dirShas = Array.from({ length: 30 }, (_, at) => createHash('sha1').update(`tree:src/d${at}/`).digest('hex'));
    const askedTrees = github.asked.filter((path) => dirShas.some((sha) => path.endsWith(`/git/trees/${sha}`)));

    expect(askedTrees).toEqual([]);
  });

  it('stops looking up candidate paths once the source byte limit is reached', async () => {
    const chunk = 'y'.repeat(500 * 1024);
    const big = Object.fromEntries(Array.from({ length: 5 }, (_, at) => [`src/b${at}.ts`, chunk]));
    const extraDirs = Object.fromEntries(Array.from({ length: 20 }, (_, at) => [`src/d${at}/keep.ts`, '']));
    const imports = [...Object.keys(big), ...Array.from({ length: 20 }, (_, at) => `src/d${at}/missing.ts`)];
    serve(files({ ...big, ...extraDirs, [`${DIR}/hero.tsx`]: imports.map((path) => `import '../../../${path}';`).join('\n') }));

    await sources();

    const dirShas = Array.from({ length: 20 }, (_, at) => createHash('sha1').update(`tree:src/d${at}/`).digest('hex'));
    const askedTrees = github.asked.filter((path) => dirShas.some((sha) => path.endsWith(`/git/trees/${sha}`)));

    expect(askedTrees).toEqual([]);
  });

  it('caps total candidate path lookups when imports miss across many folders', async () => {
    const extraDirs = Object.fromEntries(Array.from({ length: 500 }, (_, at) => [`src/d${at}/keep.ts`, '']));
    const imports = Array.from({ length: 500 }, (_, at) => `src/d${at}/missing.ts`);
    serve(files({ ...extraDirs, [`${DIR}/hero.tsx`]: imports.map((path) => `import '../../../${path}';`).join('\n') }));

    await sources();

    const dirShas = new Set(Array.from({ length: 500 }, (_, at) => createHash('sha1').update(`tree:src/d${at}/`).digest('hex')));
    const askedTrees = github.asked.filter((path) => path.includes('/git/trees/') && dirShas.has(path.split('/').pop() ?? ''));

    expect(askedTrees.length).toBeLessThan(500);
  });
});

it('says there are no boards', async () => {
  serve({ 'package.json': '{}' });

  expect((await (await call(list, '')).json()).boards).toEqual([]);
});
