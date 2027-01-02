import { existsSync, readFileSync } from 'node:fs';
import { createServer as createSite } from 'node:http';
import { createServer, type Server } from 'node:net';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { ServerState, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { AcpId } from './ai/acp-agents';
import type { ChatRecord } from './ai/ai-chat';
import { ItemKind } from './ai/transcript';
import { StartCause, type Refused } from './dev-server';
import { memoryOnboardingStore } from './onboarding';
import { Stored, type Platform } from './platform';
import { memorySupportStore } from './support';
import { Layout } from './workspace-model';
import { MONOREPO_FILES, SIBLING_FILES, fixture } from './workspace-fixtures';

const dev = vi.hoisted(() => ({ started: [] as (string | null)[], stopped: [] as string[], upstreams: new Map<string, string>(), verdicts: new Map<string, Promise<Refused | null>>() }));

vi.mock('./dev-server', async (original) => {
  const fakeStart = async (_workspace: string, _launcher: string, _hooks: unknown, _command: string, _attach: unknown, app: string | null) => {
    const name = app ?? '';
    dev.started.push(app);
    const upstream = dev.upstreams.get(name)!;

    return {
      url: upstream,
      upstream,
      plan: { framework: 'sveltekit', appDir: name },
      launch: 'vite',
      attached: false,
      pid: null,
      command: 'vite',
      stop: () => void dev.stopped.push(name),
      exited: () => undefined,
      verdict: dev.verdicts.get(name)
    };
  };

  return { ...(await original<typeof import('./dev-server')>()), startDev: fakeStart, startDevNow: fakeStart };
});

const { inspectSession } = await import('./session');

const open: Server[] = [];
const sessions: ReturnType<typeof inspectSession>[] = [];

async function listening(): Promise<string> {
  const server = createServer();
  open.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));

  return `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
}

beforeEach(async () => {
  dev.started = [];
  dev.stopped = [];
  dev.verdicts.clear();
  for (const name of ['', 'apps/docs', 'apps/web', 'app.example', 'landing']) {
    dev.upstreams.set(name, await listening());
  }
});

afterEach(async () => {
  await Promise.all(sessions.splice(0).map((session) => session.stop()));
  open.splice(0).forEach((server) => server.close());
});

async function opened(files: Record<string, string>, stored: Record<string, unknown> = {}, onsend: (m: ViewMessage) => void = () => undefined) {
  const sent: ViewMessage[] = [];
  const memory = new Map<string, unknown>(Object.entries(stored));
  let handle: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => void (sent.push(m), onsend(m)),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: (key: string) => memory.get(key),
    store: async (key: string, value: unknown) => void memory.set(key, value),
    log: () => undefined,
    notify: () => undefined,
    warn: async () => false,
    chooseApp: async () => null,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    support: memorySupportStore()
  } as unknown as Platform;
  const folder = fixture(files);
  const session = inspectSession(platform, folder);
  sessions.push(session);
  await session.start();
  const send = async (m: HostMessage) => {
    await handle(m);
    await new Promise((r) => setTimeout(r, 30));
  };
  const shown = () => sent.filter((m): m is Extract<ViewMessage, { kind: ToView.Workspace }> => m.kind === ToView.Workspace);

  return { session, sent, send, shown, folder, memory };
}

describe('a monorepo opened with several apps', () => {
  it('opens the first project without asking and shows the switcher', async () => {
    const t = await opened(MONOREPO_FILES);

    expect(t.session.root()).toBe(join(t.folder, 'apps/docs'));
    expect(t.shown().at(-1)).toMatchObject({ layout: Layout.Monorepo, current: 'apps/docs', projects: [expect.objectContaining({ path: 'apps/docs' }), expect.objectContaining({ path: 'apps/web' })] });
    expect(t.sent.some((m) => m.kind === ToView.Apps && m.apps.length > 0)).toBe(false);
  });

  it('opens the project it remembers', async () => {
    const t = await opened(MONOREPO_FILES, { [Stored.App]: 'apps/web' });

    expect(t.session.root()).toBe(join(t.folder, 'apps/web'));
    expect(t.shown().at(-1)?.current).toBe('apps/web');
  });
});

describe('sibling repos opened from their parent folder', () => {
  it('lists both repos as projects', async () => {
    const t = await opened(SIBLING_FILES);

    expect(t.shown().at(-1)).toMatchObject({ layout: Layout.Siblings, current: 'app.example' });
    expect(t.shown().at(-1)?.projects.map((p) => p.path)).toEqual(['app.example', 'landing']);
  });
});

describe('one app', () => {
  it('shows no switcher', async () => {
    const t = await opened({ 'package.json': JSON.stringify({ name: 'solo', scripts: { dev: 'x' }, dependencies: { next: '15' } }) });

    expect(t.shown()).toEqual([]);
  });
});

describe('switching project', () => {
  it('starts the other project only when it is first viewed', async () => {
    const t = await opened(SIBLING_FILES);
    expect(dev.started).toEqual(['app.example']);

    await t.send({ kind: ToHost.PickApp, app: 'landing' });

    expect(dev.started).toEqual(['app.example', 'landing']);
    expect(t.session.root()).toBe(join(t.folder, 'landing'));
    expect(t.shown().at(-1)?.current).toBe('landing');
  });

  it('keeps the first project running and brings it back without a new start', async () => {
    const t = await opened(SIBLING_FILES);
    await t.send({ kind: ToHost.PickApp, app: 'landing' });
    await t.send({ kind: ToHost.PickApp, app: 'app.example' });

    expect(dev.started).toEqual(['app.example', 'landing']);
    expect(dev.stopped).toEqual([]);
    expect(t.session.url()).toBe(dev.upstreams.get('app.example'));
  });

  it('stops every project it started when the session ends', async () => {
    const t = await opened(SIBLING_FILES);
    await t.send({ kind: ToHost.PickApp, app: 'landing' });
    sessions.splice(sessions.indexOf(t.session), 1);
    await t.session.stop();

    expect(dev.stopped.sort()).toEqual(['app.example', 'landing']);
  });

  it('shows the switcher again to an editor that connects later', async () => {
    const t = await opened(MONOREPO_FILES);
    t.sent.length = 0;
    await t.send({ kind: ToHost.Ready });

    expect(t.shown()).toHaveLength(1);
  });
});

describe('chats of a project with several apps', () => {
  it('saves chats in the project folder whichever app is picked', async () => {
    const chat: ChatRecord = { id: 'one', agent: AcpId.OpenCode, title: 'Blue', createdAt: 1, updatedAt: 1, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [{ kind: ItemKind.Note, text: 'make it blue' }] };
    const t = await opened(MONOREPO_FILES, { [Stored.AiChats]: [chat] });
    const index = join(t.folder, '.feega/chats/index.json');
    const title = () => (existsSync(index) ? JSON.parse(readFileSync(index, 'utf8')).one?.title : null);

    await t.send({ kind: ToHost.AiList });
    await expect.poll(title).toBe('Blue');
    await t.send({ kind: ToHost.AiRename, chat: 'one', title: 'Bluer' });
    await expect.poll(title).toBe('Bluer');
    expect(existsSync(join(t.folder, 'apps/docs/.feega/chats'))).toBe(false);

    await t.send({ kind: ToHost.PickApp, app: 'apps/web' });
    await t.send({ kind: ToHost.AiRename, chat: 'one', title: 'Bluest' });
    await expect.poll(title).toBe('Bluest');
    expect(existsSync(join(t.folder, 'apps/web/.feega/chats'))).toBe(false);
  });
});

describe('a production host that a project stands for', () => {
  const HOSTS = { '.feega/workspace.json': JSON.stringify({ hosts: { 'landing.example': 'landing' } }) };
  const asked = (t: Awaited<ReturnType<typeof opened>>) => t.send({ kind: ToHost.Externals, urls: ['https://landing.example/pricing'] });
  const served = (t: Awaited<ReturnType<typeof opened>>) => t.sent.filter((m): m is Extract<ViewMessage, { kind: ToView.Externals }> => m.kind === ToView.Externals).at(-1)?.origins ?? [];

  it('is announced to the editor with the hosts of the workspace', async () => {
    const t = await opened({ ...SIBLING_FILES, ...HOSTS });

    expect(t.shown().at(-1)?.hosts).toEqual({ 'landing.example': 'landing' });
  });

  it('starts its project the first time a page of the host is wanted, not before', async () => {
    const t = await opened({ ...SIBLING_FILES, ...HOSTS });
    expect(dev.started).toEqual(['app.example']);

    await asked(t);

    expect(dev.started).toEqual(['app.example', 'landing']);
    expect(served(t)).toEqual([expect.objectContaining({ id: 'landing.example', origin: 'https://landing.example' })]);
    expect(t.session.root()).toBe(join(t.folder, 'app.example'));
  });

  it('serves the project that is already open without starting it again', async () => {
    const t = await opened({ ...SIBLING_FILES, ...HOSTS }, { [Stored.App]: 'landing' });

    await asked(t);

    expect(dev.started).toEqual(['landing']);
    expect(served(t)).toHaveLength(1);
  });

  it('is adopted, not started twice, when the project is opened afterwards', async () => {
    const t = await opened({ ...SIBLING_FILES, ...HOSTS });
    await asked(t);

    await t.send({ kind: ToHost.PickApp, app: 'landing' });

    expect(dev.started).toEqual(['app.example', 'landing']);
    expect(t.session.url()).toBe(dev.upstreams.get('landing'));
  });

  it('is stopped with the session', async () => {
    const t = await opened({ ...SIBLING_FILES, ...HOSTS });
    await asked(t);
    sessions.splice(sessions.indexOf(t.session), 1);
    await t.session.stop();

    expect(dev.stopped.sort()).toEqual(['app.example', 'landing']);
  });
});

describe('flows of a project', () => {
  const FLOW = JSON.stringify({ name: 'Pro', slug: 'pro', start: '/pricing', viewport: { w: 1, h: 1 }, steps: [{ url: '/pricing', kind: 'navigate', label: 'Go to /pricing', src: null, rect: null, image: '' }] });
  const shownFlows = (t: Awaited<ReturnType<typeof opened>>) => t.sent.filter((m): m is Extract<ViewMessage, { kind: ToView.Flows }> => m.kind === ToView.Flows).at(-1)?.flows.map((f) => f.flow.slug);

  it('are the ones of the project in view after a switch', async () => {
    const t = await opened({ ...SIBLING_FILES, 'landing/.feega/flows/pro.json': FLOW });
    await t.send({ kind: ToHost.FlowsShow });
    expect(shownFlows(t)).toEqual([]);

    await t.send({ kind: ToHost.PickApp, app: 'landing' });

    expect(shownFlows(t)).toEqual(['pro']);
  });
});

describe('one history across projects', () => {
  const CARD = { 'src/Card.tsx': "import styles from './Card.module.css';\n\nexport function Card() {\n  return <div className={styles.card}>card</div>;\n}\n", 'src/Card.module.css': '.card {\n  padding: 4px;\n}\n' };
  const withCards = (files: Record<string, string>) => ({ ...files, ...Object.fromEntries(['app.example', 'landing'].flatMap((dir) => Object.entries(CARD).map(([path, text]) => [`${dir}/${path}`, text]))) });
  const colour = (route: string) => ({ at: 'src/Card.tsx:4:10', prop: LiveProp.Color, value: 'blue', css: { color: 'blue' }, route, selector: '.card', viewport: 1280 });
  const cssOf = (t: Awaited<ReturnType<typeof opened>>, dir: string) => readFileSync(join(t.folder, dir, 'src/Card.module.css'), 'utf8');
  const lastOf = <K extends ToView>(t: Awaited<ReturnType<typeof opened>>, kind: K) => t.sent.filter((m): m is Extract<ViewMessage, { kind: K }> => m.kind === kind).at(-1);
  const edited = async () => {
    const t = await opened(withCards(SIBLING_FILES));
    await t.send({ kind: ToHost.Edit, ask: colour('/') });
    await t.send({ kind: ToHost.PickApp, app: 'landing' });

    return t;
  };

  it('lists in Changes only the edits of the project in view', async () => {
    const t = await edited();

    expect(lastOf(t, ToView.History)).toMatchObject({ changes: [], canUndo: true });
  });

  it('brings back the edits of a project when it is in view again', async () => {
    const t = await edited();
    await t.send({ kind: ToHost.PickApp, app: 'app.example' });

    expect(lastOf(t, ToView.History)?.changes).toHaveLength(1);
  });

  it('undoes an edit of another project in that project, after moving there', async () => {
    const t = await edited();

    await t.send({ kind: ToHost.Undo });

    expect(cssOf(t, 'app.example')).not.toContain('color: blue');
    expect(cssOf(t, 'landing')).toBe(CARD['src/Card.module.css']);
    expect(t.session.root()).toBe(join(t.folder, 'app.example'));
  });

  it('says where it went and what it undid, even for a project it had to switch to', async () => {
    const t = await edited();

    await t.send({ kind: ToHost.Undo });

    expect(lastOf(t, ToView.Located)).toMatchObject({ route: '/', viewport: 1280, selector: '.card' });
    expect(lastOf(t, ToView.Undone)).toMatchObject({ redo: false, project: 'app.example', route: '/', selector: '.card' });
  });

  it('undoes the newest edit first, whichever project it is in', async () => {
    const t = await edited();
    await t.send({ kind: ToHost.Edit, ask: colour('/pricing') });

    await t.send({ kind: ToHost.Undo });
    expect(cssOf(t, 'landing')).not.toContain('color: blue');
    expect(cssOf(t, 'app.example')).toContain('color: blue');

    await t.send({ kind: ToHost.Undo });
    expect(cssOf(t, 'app.example')).not.toContain('color: blue');
  });

  it('redoes in the order undone, across projects', async () => {
    const t = await edited();
    await t.send({ kind: ToHost.Edit, ask: colour('/pricing') });
    await t.send({ kind: ToHost.Undo });
    await t.send({ kind: ToHost.Undo });

    await t.send({ kind: ToHost.Redo });
    expect(cssOf(t, 'app.example')).toContain('color: blue');
    expect(cssOf(t, 'landing')).not.toContain('color: blue');
    expect(t.session.root()).toBe(join(t.folder, 'app.example'));

    await t.send({ kind: ToHost.Redo });
    expect(cssOf(t, 'landing')).toContain('color: blue');
  });

  it('reviews each edit against its own project, though both number their edits from one', async () => {
    const t = await edited();
    await t.send({ kind: ToHost.Edit, ask: { ...colour('/'), value: 'red', css: { color: 'red' } } });

    const row = lastOf(t, ToView.History)?.changes[0];

    expect(JSON.stringify(row?.diffs)).toContain('red');
    expect(JSON.stringify(row?.diffs)).not.toContain('blue');
  });

  it('drops what could be redone in another project once a new edit is made', async () => {
    const t = await edited();
    await t.send({ kind: ToHost.Undo });
    await t.send({ kind: ToHost.PickApp, app: 'landing' });
    await t.send({ kind: ToHost.Edit, ask: colour('/') });

    await t.send({ kind: ToHost.Redo });

    expect(cssOf(t, 'app.example')).not.toContain('color: blue');
  });
});

describe('the first page is slow to compile', () => {
  const FAST_START_MS = 1000;

  it('start does not wait for it', async () => {
    const began = Date.now();

    await opened(SIBLING_FILES);

    expect(Date.now() - began).toBeLessThan(FAST_START_MS);
  });

  describe('and turns out missing', () => {
    const LATE_MS = 600;
    const FILES = { ...SIBLING_FILES, 'app.example/src/routes/about/+page.svelte': '<h1>About</h1>', 'app.example/src/routes/team/+page.svelte': '<h1>Team</h1>' };
    const lastRoute = (t: Awaited<ReturnType<typeof opened>>) => t.sent.filter((m): m is Extract<ViewMessage, { kind: ToView.App }> => m.kind === ToView.App).at(-1)?.route;

    beforeEach(async () => {
      const site = createSite((request, reply) => void setTimeout(() => reply.writeHead(request.url === '/' ? 404 : 200).end(), request.url === '/' ? LATE_MS : 0));
      open.push(site);
      await new Promise<void>((r) => site.listen(0, '127.0.0.1', r));
      dev.upstreams.set('app.example', `http://127.0.0.1:${(site.address() as { port: number }).port}/`);
    });

    it('moves to a page that exists', async () => {
      const t = await opened(FILES);

      await expect.poll(() => lastRoute(t), { timeout: 3000 }).toBe('/about');
    });

    it('leaves the person on the page they went to meanwhile', async () => {
      const t = await opened(FILES);

      await t.session.showRoute('/team');
      await new Promise((r) => setTimeout(r, LATE_MS * 2));

      expect(lastRoute(t)).toBe('/team');
    });
  });
});

describe('the page of each project', () => {
  const routeShown = (t: Awaited<ReturnType<typeof opened>>) => t.sent.filter((m): m is Extract<ViewMessage, { kind: ToView.App }> => m.kind === ToView.App).at(-1)?.route;

  it('is the one left open there when the project comes back', async () => {
    const t = await opened(SIBLING_FILES);

    await t.send({ kind: ToHost.PickApp, app: 'landing', route: '/docs' });
    expect(routeShown(t)).toBe('/');

    await t.send({ kind: ToHost.PickApp, app: 'app.example', route: '/pricing' });
    expect(routeShown(t)).toBe('/docs');

    await t.send({ kind: ToHost.PickApp, app: 'landing', route: '/docs' });
    expect(routeShown(t)).toBe('/pricing');
  });
});

describe('a server that turns out not to be a website after the editor opened', () => {
  const NOT_WEB: Refused = { refused: 'it answers with JSON, not a web page', cause: StartCause.NotWeb };
  const serverStates = (t: Awaited<ReturnType<typeof opened>>) => t.sent.filter((m): m is Extract<ViewMessage, { kind: ToView.Server }> => m.kind === ToView.Server);

  function lateAnswerOf(app: string) {
    let answer: (refused: Refused | null) => void = () => undefined;
    dev.verdicts.set(app, new Promise((resolve) => void (answer = resolve)));

    return async () => {
      answer(NOT_WEB);
      await dev.verdicts.get(app);
      await new Promise((r) => setTimeout(r, 0));
    };
  }

  it('is stopped once and the person reads why', async () => {
    const answer = lateAnswerOf('app.example');
    const t = await opened(SIBLING_FILES);
    expect(t.session.url()).toBe(dev.upstreams.get('app.example'));

    await answer();

    expect(dev.stopped).toEqual(['app.example']);
    expect(serverStates(t).at(-1)).toMatchObject({ state: ServerState.Stopped, reason: expect.stringContaining('JSON') });
    expect(t.session.url()).toBeNull();
  });

  it('is stopped without touching the project the person moved to', async () => {
    const answer = lateAnswerOf('app.example');
    const t = await opened(SIBLING_FILES);
    await t.send({ kind: ToHost.PickApp, app: 'landing' });
    t.sent.length = 0;

    await answer();

    expect(dev.stopped).toEqual(['app.example']);
    expect(t.session.url()).toBe(dev.upstreams.get('landing'));
    expect(serverStates(t)).toEqual([]);
  });

  it('is refused also when the person left it and came back before the answer', async () => {
    const answer = lateAnswerOf('app.example');
    const t = await opened(SIBLING_FILES);
    await t.send({ kind: ToHost.PickApp, app: 'landing' });
    await t.send({ kind: ToHost.PickApp, app: 'app.example' });

    await answer();

    expect(dev.stopped).toEqual(['app.example']);
    expect(serverStates(t).at(-1)).toMatchObject({ state: ServerState.Stopped });
  });

  it('stays stopped when the answer comes while the page is being shown', async () => {
    const answer = lateAnswerOf('app.example');

    const t = await opened(SIBLING_FILES, {}, (m) => void (m.kind === ToView.App && answer()));

    await expect.poll(() => dev.stopped).toEqual(['app.example']);
    expect(serverStates(t).at(-1)).toMatchObject({ state: ServerState.Stopped });
  });
});
