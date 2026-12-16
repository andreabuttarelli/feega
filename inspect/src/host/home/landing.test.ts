import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { editorServer, type EditorServer } from '../editor-server';
import { Stack } from '../../../../cli/lib/scaffold/stacks';
import { Template } from '../../../../cli/lib/scaffold/templates';
import { HomeAction, type HomeRow } from '../../../../packages/home-ui/src/host';
import { Verdict } from '../../../../cli/lib/figma-sites/report';
import { MigrateState } from '../../../../packages/home-ui/src/host';
import { homeLanding, type LandingDeps } from './landing';

const ROW: HomeRow = { name: 'app-a', framework: 'vite', dir: '/Users/me/code/app-a', at: 1, projectId: null, action: HomeAction.OpenLocal, browserUrl: null, cloneUrl: null, lines: [], active: false };
const HOME_HEADER = { 'x-feega-home': '1', 'content-type': 'application/json' };

let webview = '';
let server: EditorServer | null = null;

const depsOf = (over: Partial<LandingDeps> = {}): LandingDeps => ({
  cwd: '/work',
  home: '/Users/me',
  rows: async () => [ROW],
  documents: '/Users/me/Documents',
  edit: vi.fn(async () => ({ ok: true as const })),
  scaffold: vi.fn(async (ask) => ({ ok: true as const, dir: join(ask.parent, ask.name) })),
  migrate: vi.fn(async (_ask, say) => (say('reading'), { verdict: Verdict.Passed, lines: ['OK: done'] })),
  ...over
});

const start = async (deps: LandingDeps) => {
  server = await editorServer(webview, 0, undefined, homeLanding(deps));

  return server.url.slice(0, -1);
};

const post = (base: string, path: string, body: unknown, headers: Record<string, string> = HOME_HEADER) => fetch(`${base}${path}`, { method: 'POST', headers: { origin: base, ...headers }, body: JSON.stringify(body) });

beforeEach(() => {
  webview = mkdtempSync(join(tmpdir(), 'feega-webview-'));
  mkdirSync(join(webview, 'home'));
  writeFileSync(join(webview, 'home', 'home.js'), 'console.log(1)');
  writeFileSync(join(webview, 'home', 'home.css'), 'body{}');
});

afterEach(async () => {
  await server?.close();
  server = null;
  rmSync(webview, { recursive: true, force: true });
});

describe('the browser home', () => {
  it('serves the home page at the root while there is no project', async () => {
    const base = await start(depsOf());

    const page = await (await fetch(`${base}/`)).text();

    expect(page).toContain('/home/home.js');
    expect(page).not.toContain('/panel.js');
  });

  it('serves its own script and styles', async () => {
    const base = await start(depsOf());

    expect(await (await fetch(`${base}/home/home.js`)).text()).toBe('console.log(1)');
    expect((await fetch(`${base}/home/home.css`)).headers.get('content-type')).toContain('text/css');
  });

  it('does not serve files outside its own folder', async () => {
    writeFileSync(join(webview, 'secret.txt'), 'no');
    const base = await start(depsOf());

    expect((await fetch(`${base}/home/..%2fsecret.txt`)).status).toBe(404);
    expect((await fetch(`${base}/secret.txt`)).status).toBe(404);
  });

  it('lists the rows and the folder new projects start in', async () => {
    const base = await start(depsOf());

    const model = await (await fetch(`${base}/home/api/model`, { headers: { ...HOME_HEADER, origin: base } })).json();

    expect(model).toEqual({ rows: [ROW], documents: '/Users/me/Documents' });
  });
});

describe('opening a project from the browser home', () => {
  it('edits the project like npx feega <path> and the root becomes the editor', async () => {
    const deps = depsOf();
    const base = await start(deps);

    const reply = await post(base, '/home/api/open', { dir: '/Users/me/code/app-a' });

    expect(await reply.json()).toEqual({ ok: true });
    expect(deps.edit).toHaveBeenCalledWith('/Users/me/code/app-a');
    const page = await (await fetch(`${base}/`)).text();
    expect(page).toContain('/panel.js');
  });

  it('expands ~ to the home folder and resolves relative paths from where feega ran', async () => {
    const deps = depsOf({ edit: vi.fn(async () => ({ ok: false as const, reason: 'no' })) });
    const base = await start(deps);

    await post(base, '/home/api/open', { dir: '~/code/app-a' });
    await post(base, '/home/api/open', { dir: 'sibling' });

    expect(deps.edit).toHaveBeenNthCalledWith(1, '/Users/me/code/app-a');
    expect(deps.edit).toHaveBeenNthCalledWith(2, '/work/sibling');
  });

  it('stays on the home and says why when the folder holds no web app', async () => {
    const base = await start(depsOf({ edit: async () => ({ ok: false, reason: 'No web app in that folder.' }) }));

    const reply = await post(base, '/home/api/open', { dir: '/nowhere' });

    expect(await reply.json()).toEqual({ ok: false, reason: 'No web app in that folder.' });
    expect(await (await fetch(`${base}/`)).text()).toContain('/home/home.js');
  });

  it('refuses a request that does not come from its own page', async () => {
    const deps = depsOf();
    const base = await start(deps);

    const foreign = await post(base, '/home/api/open', { dir: '/x' }, { ...HOME_HEADER, origin: 'http://evil.test' });
    const bare = await post(base, '/home/api/open', { dir: '/x' }, { 'content-type': 'application/json' });

    expect(foreign.status).toBe(403);
    expect(bare.status).toBe(403);
    expect(deps.edit).not.toHaveBeenCalled();
  });
});

describe('creating a project from the browser home', () => {
  it('scaffolds the starter then edits it', async () => {
    const deps = depsOf();
    const base = await start(deps);
    const ask = { parent: '/Users/me/Documents', name: 'my-site', stack: Stack.ReactVite, template: Template.Landing };

    const reply = await post(base, '/home/api/create', ask);

    expect(deps.scaffold).toHaveBeenCalledWith(ask);
    expect(deps.edit).toHaveBeenCalledWith('/Users/me/Documents/my-site');
    expect(await reply.json()).toEqual({ ok: true });
  });

  it('does not edit anything when the starter fails', async () => {
    const deps = depsOf({ scaffold: async () => ({ ok: false, reason: 'already has files' }) });
    const base = await start(deps);

    const reply = await post(base, '/home/api/create', { parent: '/p', name: 'x', stack: Stack.ReactVite, template: Template.Landing });

    expect(await reply.json()).toEqual({ ok: false, reason: 'already has files' });
    expect(deps.edit).not.toHaveBeenCalled();
  });
});

describe('migrating from Figma Sites in the browser home', () => {
  const ask = { url: 'https://simon.figma.site/', parent: '/Users/me/Documents' };

  const finished = async (base: string) => {
    for (;;) {
      const progress = (await (await post(base, '/home/api/migrate-progress', null)).json()) as { state: MigrateState; lines: string[]; reason: string };
      if (progress.state !== MigrateState.Running) {
        return progress;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  };

  it('imports into a folder named after the site, reports the steps, then edits it', async () => {
    const deps = depsOf();
    const base = await start(deps);

    const started = await post(base, '/home/api/migrate', ask);
    const progress = await finished(base);

    expect(await started.json()).toEqual({ ok: true });
    expect(deps.migrate).toHaveBeenCalledWith({ url: ask.url, dir: '/Users/me/Documents/simon' }, expect.any(Function));
    expect(progress).toEqual({ state: MigrateState.Done, lines: ['reading', 'OK: done'], reason: '' });
    expect(deps.edit).toHaveBeenCalledWith('/Users/me/Documents/simon');
  });

  it('keeps a copy that does not match the original and says so, without opening it', async () => {
    const deps = depsOf({ migrate: async () => ({ verdict: Verdict.Failed, lines: ['x', 'FAILED: it differs'] }) });
    const base = await start(deps);

    await post(base, '/home/api/migrate', ask);
    const progress = await finished(base);

    expect(progress).toMatchObject({ state: MigrateState.Failed, reason: 'FAILED: it differs' });
    expect(deps.edit).not.toHaveBeenCalled();
  });

  it('says why when the import throws', async () => {
    const deps = depsOf({ migrate: async () => Promise.reject(new Error('/x already has files.')) });
    const base = await start(deps);

    await post(base, '/home/api/migrate', ask);

    expect(await finished(base)).toMatchObject({ state: MigrateState.Failed, reason: '/x already has files.' });
  });

  it('refuses an address that is not a site and a second import while one runs', async () => {
    const deps = depsOf({ migrate: () => new Promise(() => undefined) });
    const base = await start(deps);

    expect(await (await post(base, '/home/api/migrate', { ...ask, url: 'nope' })).json()).toMatchObject({ ok: false });
    await post(base, '/home/api/migrate', ask);
    expect(await (await post(base, '/home/api/migrate', ask)).json()).toMatchObject({ ok: false });
  });
});
