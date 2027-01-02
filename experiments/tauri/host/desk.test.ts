import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settingsStore } from '../../../desktop/src/main/store';
import type { CliEvents } from '../../../desktop/src/main/cli-process';
import { BEHIND_LIMIT, IDLE_CLOSE_MS } from '../../../desktop/src/main/behind';
import type { ReachAt } from '../../../inspect/src/host/peer/desk-lines';
import { Site } from '../../../inspect/src/host/peer/site';
import { freeFolder } from '../../../inspect/src/host/ai/free-folder';
import { projectKey } from '../../../inspect/src/host/phone/elsewhere';
import { Asker, askingLine, deniedLine, FolderAccess, type FolderDoor } from '../../../inspect/src/host/folder-access';
import { DeskAct, type DeskSummary } from '../../../inspect/src/webview/project-menu';
import { PublishMark } from '../../../inspect/src/webview/publish-button';
import { HARD_LIMIT_BYTES, SOFT_LIMIT_BYTES } from './engine-memory';
import { LAUNCH, Order, deskService, hostEnv, loadLoginPath, type HomePorts, type OrderOf, type Ports } from './desk';

type Host = { dir: string; port: number; events: CliEvents; site: Site; stopped: boolean; given: string[]; told: ReachAt[] };

let data: string;
let shop: string;
let blog: string;
let hosts: Host[];
let orders: OrderOf[];
let logged: unknown[][];

const settled = () => new Promise((done) => setTimeout(done, 5));
const saved = () => JSON.parse(readFileSync(join(data, 'settings.json'), 'utf8'));
const writeChats = (dir: string, ids: string[]) => {
  mkdirSync(join(dir, '.feega', 'chats'), { recursive: true });
  const rows = Object.fromEntries(ids.map((id, at) => [id, { id, agent: 'claude', slug: null, title: id, createdAt: at, updatedAt: at, archived: false }]));
  writeFileSync(join(dir, '.feega', 'chats', 'index.json'), JSON.stringify(rows));
};
const last = (kind: Order) => orders.filter((order) => order.do === kind).at(-1);
const SUMMARY_FIELDS = ['working', 'waiting', 'editing', 'publishMark', 'publishDisabled', 'canPublish', 'hasGit', 'workingChats', 'waitingChats'] as const satisfies readonly (keyof DeskSummary)[];
type MissingSummaryField = Exclude<keyof DeskSummary, (typeof SUMMARY_FIELDS)[number]>;
const summaryCoversDesk: MissingSummaryField extends never ? true : never = true;
const snakeOf = (field: string) => field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const up = async (at: number, port: number) => {
  hosts[at].events.onUrl(`http://127.0.0.1:${port}/`);
  await settled();
};

const home: HomePorts = {
  signedIn: () => false,
  cloud: () => [],
  arrive: async (dir) => ({ dir, name: 'shop', work: null, first: null, stage: null }),
  changed: () => undefined,
  openCloud: () => undefined,
  cancelSignIn: () => undefined,
  signOut: () => undefined,
  flush: async () => undefined
};

const service = (ports: Partial<Ports> = {}) =>
  deskService({
    store: settingsStore(data),
    platform: 'darwin',
    send: (order) => void orders.push(order),
    userHome: realpathSync(data),
    log: (...entry) => void logged.push(entry),
    start: async (dir, port, events, site) => {
      const host: Host = { dir: dir ?? '', port, events, site, stopped: false, given: [], told: [] };
      hosts.push(host);

      return {
        pid: hosts.length,
        give: (root: string) => void host.given.push(root),
        secret: `secret-${hosts.length}`,
        reached: (at: ReachAt) => void host.told.push(at),
        stop: async () => {
          host.stopped = true;
          events.onExit('', { code: 0, signal: null });
        }
      };
    },
    ...ports
  });

const opened = async (desk: ReturnType<typeof service>, dir: string) => {
  desk.hear({ say: 'open', dir });
  await settled();
  await up(hosts.length - 1, 4100 + hosts.length);
  desk.hear({ say: 'loaded', label: (last(Order.Navigate) as { label: string }).label });
};

beforeEach(() => {
  data = mkdtempSync(join(tmpdir(), 'feega-desk-'));
  shop = join(data, 'shop');
  blog = join(data, 'blog');
  mkdirSync(shop);
  mkdirSync(blog);
  hosts = [];
  orders = [];
  logged = [];
});

afterEach(() => rmSync(data, { recursive: true, force: true }));

describe('the desk', () => {
  it('opens every dropped folder, the last one in front, and keeps the open one', async () => {
    const docs = join(data, 'docs');
    mkdirSync(docs);
    for (const dir of [shop, blog, docs]) {
      writeFileSync(join(dir, 'package.json'), '{"scripts":{"dev":"vite"},"devDependencies":{"vite":"1"}}');
    }
    const desk = service({ home });
    await opened(desk, shop);

    desk.hear({ say: 'drop', dirs: [blog, docs] });
    await settled();

    expect(desk.projects().map((project) => project.dir)).toEqual([shop, blog, docs]);
    expect(hosts.some((host) => host.stopped)).toBe(false);
    await up(hosts.length - 1, 4200);
    desk.hear({ say: 'loaded', label: desk.projects()[2].label });
    expect(desk.current()).toBe(desk.projects()[2].label);
  });

  it('says why a folder dropped on the home screen did not open', async () => {
    const desk = service({ home });
    desk.hear({ say: 'start', dir: null });
    await settled();
    await up(0, 4100);
    desk.hear({ say: 'loaded', label: (last(Order.Navigate) as { label: string }).label });

    desk.hear({ say: 'drop', dirs: [`${shop}-moved`] });

    await expect.poll(() => last(Order.Say)).toMatchObject({ why: expect.stringContaining('not there') });
  });

  it('shows the empty state on a first launch and starts no editor', () => {
    service().hear({ say: 'start', dir: null });

    expect(last(Order.Launch)).toBeDefined();
    expect(hosts).toEqual([]);
  });

  it('keeps the open projects through quitting and reopens the last one', async () => {
    const first = service();
    await opened(first, shop);
    await opened(first, blog);
    await first.close();

    expect(hosts.every((host) => host.stopped)).toBe(true);
    expect(saved()).toMatchObject({ openDirs: [shop, blog], activeDir: blog });

    hosts = [];
    service().hear({ say: 'start', dir: null });
    await settled();

    expect(hosts.map((host) => host.dir)).toEqual([blog]);
    expect(saved().openDirs).toEqual([shop, blog]);
  });

  it('shows the empty state when the last project folder is gone', async () => {
    const first = service();
    await opened(first, shop);
    await first.close();
    rmSync(shop, { recursive: true });
    hosts = [];
    orders = [];
    service().hear({ say: 'start', dir: null });

    expect(last(Order.Launch)).toBeDefined();
    expect(hosts).toEqual([]);
  });

  it('keeps the project in recents and says why when its editor cannot start', async () => {
    const desk = service();
    desk.hear({ say: 'open', dir: shop });
    await settled();
    hosts[0].events.onExit('port is taken', { code: 1, signal: null });

    expect(last(Order.Launch)).toMatchObject({ why: 'port is taken' });
    expect(saved().recents.map((recent: { dir: string }) => recent.dir)).toEqual([shop]);
  });

  it('opens no folder a page names unless it was opened before', async () => {
    const desk = service();
    await opened(desk, shop);
    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.Switch, key: blog });
    await settled();

    expect(hosts.map((host) => host.dir)).toEqual([shop]);
  });

  it('reloads every open editor without restarting it', async () => {
    const desk = service();
    await opened(desk, shop);
    await opened(desk, blog);
    orders = [];

    await desk.reload();

    expect(orders.filter((order) => order.do === Order.Navigate)).toMatchObject([
      { label: 'project-1', url: 'http://127.0.0.1:4101/' },
      { label: 'project-2', url: 'http://127.0.0.1:4102/' }
    ]);
    expect(hosts.some((host) => host.stopped)).toBe(false);
  });

  it('starts a crashed editor again on the same port', async () => {
    const desk = service();
    await opened(desk, shop);
    hosts[0].events.onExit('boom', { code: 1, signal: null });
    await settled();

    expect(hosts[1]).toMatchObject({ dir: shop, port: 4101 });
  });

  it('goes to the empty state, not out, when the last project is closed', async () => {
    const desk = service();
    await opened(desk, shop);
    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.CloseProject, key: 'project-1' });
    await settled();

    expect(last(Order.Show)).toMatchObject({ label: LAUNCH });
    expect(hosts[0].stopped).toBe(true);
    expect(saved().openDirs).toEqual([]);
  });

  it('reloads a crashed editor page, then stops and offers to try again', async () => {
    const desk = service();
    await opened(desk, shop);
    orders = [];
    desk.hear({ say: 'crashed', label: 'project-1' });
    expect(last(Order.Navigate)).toMatchObject({ label: 'project-1', url: 'http://127.0.0.1:4101/' });

    [2, 3, 4].forEach(() => desk.hear({ say: 'crashed', label: 'project-1' }));
    await settled();

    expect(hosts[0].stopped).toBe(true);
    expect(last(Order.Launch)).toMatchObject({ why: expect.stringContaining('keeps closing'), retry: 'project-1' });
  });

  it('offers to try again with the log when the editor keeps stopping', async () => {
    const desk = service();
    await opened(desk, shop);
    for (const at of [0, 1, 2, 3]) {
      hosts[at].events.onExit(`boom ${at}`, { code: 1, signal: null });
      await settled();
      at < 3 && (await up(at + 1, 4101));
    }

    expect(last(Order.Launch)).toMatchObject({ why: expect.stringContaining('boom 3'), retry: 'project-1' });
    desk.hear({ say: 'act', label: LAUNCH, act: DeskAct.Switch, key: 'project-1' });
    await settled();
    expect(hosts).toHaveLength(5);
  });

  it('offers another open project when the one in front fails, even one still asleep', async () => {
    const store = settingsStore(data);
    store.remember([shop, blog], shop);
    const desk = service({ store });
    desk.hear({ say: 'start', dir: null });
    await settled();
    hosts[0].events.onExit('boom', { code: 1, signal: null });

    expect(last(Order.Launch)).toMatchObject({ retry: 'project-1', back: 'project-2' });
  });

  it('leaves a linked folder closed until it was opened here once', async () => {
    const desk = service();
    desk.hear({ say: 'start', dir: shop });
    desk.hear({ say: 'link', url: `feega://proposal?${new URLSearchParams({ dir: blog, id: 'p1' })}` });
    await settled();

    expect(hosts.map((host) => host.dir)).toEqual([shop]);
  });

  it('opens a link that arrives while the first editor is still starting', async () => {
    settingsStore(data).visit(blog);
    const desk = service();
    desk.hear({ say: 'start', dir: shop });
    desk.hear({ say: 'link', url: `feega://proposal?${new URLSearchParams({ dir: blog, id: 'p1' })}` });
    await settled();

    expect(hosts.map((host) => host.dir)).toEqual([shop, blog]);
  });

  describe('an engine that uses too much memory', () => {
    const LIGHT = SOFT_LIMIT_BYTES - 1;
    let used: number | null;
    let fat: number | null;
    let steps: string[];

    const heavy = async (turn: { working: boolean }) => {
      steps = [];
      fat = null;
      used = LIGHT;
      const desk = service({ usedBy: (pid) => (fat === null || fat === pid ? used : LIGHT), home: { ...home, flush: async () => void steps.push(hosts[0].stopped ? 'late' : 'saved') } });
      await opened(desk, shop);
      desk.hear({ say: 'summary', label: 'project-1', waiting: 0, ...turn });

      return desk;
    };
    const weighed = async (desk: ReturnType<typeof service>, bytes: number | null) => {
      used = bytes;
      desk.weigh();
      await settled();
    };

    it('is left alone below the limit, and where its memory cannot be read', async () => {
      const desk = await heavy({ working: false });
      await weighed(desk, LIGHT);
      await weighed(desk, null);

      expect(hosts).toHaveLength(1);
    });

    it('starts again on the same port once the page saved its work, and the page says so once', async () => {
      const desk = await heavy({ working: false });
      await weighed(desk, SOFT_LIMIT_BYTES);

      expect(steps).toEqual(['saved']);
      expect(hosts[1]).toMatchObject({ dir: shop, port: 4101 });
      used = LIGHT;
      await up(1, 4101);
      desk.hear({ say: 'loaded', label: 'project-1' });
      desk.hear({ say: 'loaded', label: 'project-1' });
      expect(orders.filter((order) => order.do === Order.Push && order.event === 'notice')).toHaveLength(1);
    });

    it('waits for the running turn, but not past the hard limit', async () => {
      const desk = await heavy({ working: true });
      await weighed(desk, HARD_LIMIT_BYTES - 1);
      expect(hosts).toHaveLength(1);

      await weighed(desk, HARD_LIMIT_BYTES);
      expect(hosts).toHaveLength(2);
    });

    it('restarts once the turn ends', async () => {
      const desk = await heavy({ working: true });
      await weighed(desk, SOFT_LIMIT_BYTES);
      desk.hear({ say: 'summary', label: 'project-1', working: false, waiting: 0 });
      await weighed(desk, SOFT_LIMIT_BYTES);

      expect(hosts).toHaveLength(2);
    });

    it('waits for the text being typed on the page, but not past the hard limit', async () => {
      const desk = await heavy({ working: false });
      desk.hear({ say: 'summary', label: 'project-1', working: false, waiting: 0, editing: true });
      await weighed(desk, HARD_LIMIT_BYTES - 1);
      expect(steps).toEqual([]);
      expect(hosts).toHaveLength(1);

      await weighed(desk, HARD_LIMIT_BYTES);
      expect(steps).toEqual(['saved']);
      expect(hosts).toHaveLength(2);
    });

    it('saves what was typed while it was away before the page loads again', async () => {
      const desk = await heavy({ working: false });
      await weighed(desk, SOFT_LIMIT_BYTES);
      used = LIGHT;
      orders = [];
      hosts[1].events.onUrl('http://127.0.0.1:4101/');
      expect(steps).toHaveLength(2);
      expect(last(Order.Navigate)).toBeUndefined();

      await settled();
      expect(last(Order.Navigate)).toMatchObject({ label: 'project-1' });
    });

    it('leaves the other projects running', async () => {
      const desk = await heavy({ working: false });
      await opened(desk, blog);
      fat = 1;
      await weighed(desk, SOFT_LIMIT_BYTES);

      expect(hosts.map((host) => host.stopped)).toEqual([true, false, false]);
    });
  });

  it('logs how a host ended', async () => {
    const desk = service();
    await opened(desk, shop);
    hosts[0].events.onExit('boom', { code: null, signal: 'SIGKILL' });

    expect(logged).toContainEqual(['host-exit', { status: 'ready', code: null, signal: 'SIGKILL' }]);
  });

  it('points the editor at the settings Electron uses, so a telemetry opt-out holds', () => {
    expect(hostEnv({}, { editorPort: 0, cloud: false }, data).FEEGA_SETTINGS_FILE).toBe(join(data, 'editor-settings.json'));
  });

  it('shows why a project failed even with another open, with a way back', async () => {
    const desk = service();
    await opened(desk, shop);
    desk.hear({ say: 'open', dir: blog });
    await settled();
    hosts[1].events.onExit('port is taken', { code: 1, signal: null });

    expect(last(Order.Launch)).toMatchObject({ why: 'port is taken', retry: 'project-2', back: 'project-1' });
    expect(last(Order.Show)).toMatchObject({ label: LAUNCH });
    desk.hear({ say: 'act', label: LAUNCH, act: DeskAct.Switch, key: 'project-1' });
    expect(last(Order.Show)).toMatchObject({ label: 'project-1' });
  });

  it('offers a downloaded update and hands the install and check asks to the app', async () => {
    const desk = service();
    await opened(desk, shop);
    desk.hear({ say: 'update', ready: true });

    expect(last(Order.State)).toMatchObject({ state: { updateReady: true } });

    const label = (last(Order.State) as { label: string }).label;
    desk.hear({ say: 'act', label, act: DeskAct.InstallUpdate, key: '' });
    desk.hear({ say: 'act', label, act: DeskAct.CheckUpdates, key: '' });

    expect(orders.map((order) => order.do)).toEqual(expect.arrayContaining([Order.Install, Order.Check]));
  });

  it('tells the editor whether its window is full screen', async () => {
    const desk = service();
    await opened(desk, shop);
    desk.hear({ say: 'fullscreen', label: 'project-1', on: true });

    expect(last(Order.State)).toMatchObject({ state: { fullScreen: true } });

    desk.hear({ say: 'fullscreen', label: 'project-1', on: false });

    expect(last(Order.State)).toMatchObject({ state: { fullScreen: false } });
  });

  it('ignores a message it does not know and keeps serving', () => {
    const desk = service();

    desk.hear({ say: 'from-a-newer-app' } as never);
    desk.hear({ say: 'start', dir: null });

    expect(last(Order.Launch)).toBeDefined();
  });
});

const atHome = async (ports: HomePorts = home) => {
  const desk = service({ home: ports });
  desk.hear({ say: 'start', dir: null });
  await settled();
  await up(0, 4100);
  const { label } = last(Order.Navigate) as { label: string };
  desk.hear({ say: 'loaded', label });

  return { desk, label };
};

const app = (dir: string) => writeFileSync(join(dir, 'package.json'), '{"dependencies":{"vite":"1"}}');

describe('one shell for every project', () => {
  const ROOM = { page: { x: 300, y: 40, w: 680, h: 540 }, size: { w: 1000, h: 600 }, over: false };
  const room = (desk: ReturnType<typeof service>, label: string, next = ROOM) => desk.hear({ say: 'act', label, act: DeskAct.SetRoom, key: JSON.stringify(next) });
  const two = async (ports: Partial<Ports> = {}) => {
    const desk = service(ports);
    await opened(desk, blog);
    await opened(desk, shop);
    const [page, shell] = desk.projects().map((project) => project.label);
    room(desk, shell);

    return { desk, page, shell };
  };

  it('puts another project in the content box and keeps the shell around it', async () => {
    const { desk, page, shell } = await two();

    desk.hear({ say: 'act', label: shell, act: DeskAct.Switch, key: page });

    expect(last(Order.Show)).toMatchObject({ label: page, shell: { label: shell, left: 300, top: 40, right: 20, bottom: 20, over: false } });
    expect(last(Order.State)).toMatchObject({ state: { seat: { page } } });
    expect(desk.current()).toBe(page);
  });

  it('raises the shell while one of its menus is over the page', async () => {
    const { desk, page, shell } = await two();
    desk.hear({ say: 'act', label: shell, act: DeskAct.Switch, key: page });

    room(desk, shell, { ...ROOM, over: true });

    expect(last(Order.Show)).toMatchObject({ label: page, shell: { label: shell, over: true } });
  });

  it('ignores a box sent by the project inside the box', async () => {
    const { desk, page, shell } = await two();
    desk.hear({ say: 'act', label: shell, act: DeskAct.Switch, key: page });
    const sent = orders.length;

    room(desk, page, { ...ROOM, over: true });

    expect(orders).toHaveLength(sent);
  });

  it('makes a project the shell when it asks for its chat', async () => {
    const { desk, page, shell } = await two();
    desk.hear({ say: 'act', label: shell, act: DeskAct.Switch, key: page });

    desk.hear({ say: 'act', label: page, act: DeskAct.TakeShell, key: '' });

    expect(last(Order.Show)).toMatchObject({ label: page, shell: null });
  });

  it('gives the whole window to the page when its shell is closed', async () => {
    const { desk, page, shell } = await two();
    desk.hear({ say: 'act', label: shell, act: DeskAct.Switch, key: page });

    desk.hear({ say: 'act', label: shell, act: DeskAct.CloseProject, key: shell });
    await settled();

    expect(last(Order.Show)).toMatchObject({ label: page, shell: null });
  });

  it('returns to the shell when the page in its box is closed', async () => {
    const { desk, page, shell } = await two();
    desk.hear({ say: 'act', label: shell, act: DeskAct.Switch, key: page });

    desk.hear({ say: 'act', label: shell, act: DeskAct.CloseProject, key: page });
    await settled();

    expect(last(Order.Show)).toMatchObject({ label: shell, shell: null });
  });

  it('switches the whole window where webviews cannot be see-through', async () => {
    const { desk, page, shell } = await two({ platform: 'win32' });

    desk.hear({ say: 'act', label: shell, act: DeskAct.Switch, key: page });

    expect(last(Order.Show)).toMatchObject({ label: page, shell: null });
  });
});

describe('the home screen', () => {
  it('is an editor waiting for a folder, not the empty page', async () => {
    const { label } = await atHome();

    expect(hosts.map((host) => host.dir)).toEqual(['']);
    expect(last(Order.Show)).toMatchObject({ label });
    expect(last(Order.Launch)).toBeUndefined();
    expect(saved().openDirs ?? []).toEqual([]);
  });

  it('becomes the project that is opened from it, in the same window', async () => {
    app(shop);
    const { desk, label } = await atHome();

    expect(await desk.open(shop)).toEqual({ ok: true });
    await settled();

    expect(hosts).toHaveLength(1);
    expect(hosts[0].given).toEqual([shop]);
    expect(orders).toContainEqual(expect.objectContaining({ do: 'push', label, event: 'arrival' }));
    expect(saved()).toMatchObject({ openDirs: [shop], activeDir: shop });
  });

  it('hands the project to the page before it looks at the other folders, which macOS can hold', async () => {
    app(shop);
    const arrived = () => orders.some((order) => order.do === Order.Push && order.event === 'arrival');
    const looks: boolean[] = [];
    let opening = false;
    const { desk } = await atHome({ ...home, changed: () => void (opening && looks.push(arrived())) });
    opening = true;

    await desk.open(shop);

    expect(looks[0]).toBe(true);
  });

  it('opens the project without its past work when that cannot be read', async () => {
    app(shop);
    const { desk, label } = await atHome({ ...home, arrive: () => Promise.reject(new Error('unreadable')) });

    expect(await desk.open(shop)).toEqual({ ok: true });
    await settled();

    expect(orders).toContainEqual({ do: Order.Push, label, event: 'arrival', payload: { dir: shop, name: 'shop', work: null, first: null, stage: null } });
    expect(hosts[0].given).toEqual([shop]);
    expect(logged).toContainEqual(['arrival-failed', { message: 'unreadable' }]);
  });

  it('gives every load of a project its newest work', async () => {
    let draft = 'old';
    const desk = service({ home: { ...home, arrive: async (dir) => ({ dir, name: 'shop', work: { draft }, first: null, stage: null }) } });
    await opened(desk, shop);
    const { label } = last(Order.Navigate) as { label: string };
    const arrivals = () => orders.filter((order) => order.do === Order.Push && order.event === 'arrival');
    await vi.waitFor(() => expect(arrivals()).toHaveLength(1), { timeout: 5000 });
    draft = 'new';
    desk.hear({ say: 'loaded', label });

    await vi.waitFor(() => expect(arrivals()).toHaveLength(2), { timeout: 5000 });
    expect(arrivals().at(-1)).toMatchObject({ label, payload: { work: { draft: 'new' } } });
  });

  it('opens a folder that has no web app as itself', async () => {
    const { desk } = await atHome();

    expect(await desk.open(blog)).toMatchObject({ ok: true });
    await vi.waitFor(() => expect(hosts[0].given).toEqual([blog]));
  });

  it('falls back to the empty page when it cannot start', async () => {
    const desk = service({ home });
    desk.hear({ say: 'start', dir: null });
    await settled();
    hosts[0].events.onExit('port is taken', { code: 1, signal: null });

    expect(last(Order.Launch)).toMatchObject({ why: 'port is taken' });
    expect(hosts).toHaveLength(1);
  });

  it('comes back when the last project is closed', async () => {
    app(shop);
    const { desk, label } = await atHome();
    await desk.open(shop);
    desk.hear({ say: 'act', label, act: DeskAct.CloseProject, key: label });
    await settled();

    expect(hosts[0].stopped).toBe(true);
    expect(hosts.map((host) => host.dir)).toEqual(['', '']);
  });
});

describe('the menus', () => {
  it('shows the home screen for a new product while a project is open', async () => {
    const desk = service({ home });
    await opened(desk, shop);
    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.NewProduct, key: '' });
    await settled();
    await up(1, 4102);
    const { label } = last(Order.Navigate) as { label: string };
    desk.hear({ say: 'loaded', label });

    expect(label).toMatch(/^home-/);
    expect(last(Order.Push)).toMatchObject({ label, event: 'product' });
    expect(last(Order.Show)).toMatchObject({ label });
  });

  it('asks the account for the cloud rows', async () => {
    const asked: (string | null)[] = [];
    const desk = service({ home: { ...home, openCloud: (id) => void asked.push(id) } });
    await opened(desk, shop);
    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.OpenCloud, key: 'p1' });
    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.CloudHome, key: '' });

    expect(asked).toEqual(['p1', null]);
  });

  it('answers the store row instead of ignoring it', async () => {
    const desk = service({ home });
    await opened(desk, shop);
    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.Store, key: '' });

    expect(last(Order.Say)).toBeDefined();
  });
});

describe('unsaved work', () => {
  const holding = () => {
    const asked: { label: string; saved: () => void }[] = [];
    const flush = (label: string) => new Promise<void>((saved) => void asked.push({ label, saved }));

    return { asked, desk: service({ home: { ...home, flush } }) };
  };

  it('is saved before a project is closed', async () => {
    const { asked, desk } = holding();
    await opened(desk, shop);
    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.CloseProject, key: 'project-1' });
    await settled();

    expect(hosts[0].stopped).toBe(false);
    asked[0].saved();
    await settled();
    expect(hosts[0].stopped).toBe(true);
  });

  it('is saved in every editor before the app quits', async () => {
    const { asked, desk } = holding();
    await opened(desk, shop);
    await opened(desk, blog);
    desk.hear({ say: 'quit' });
    await settled();

    expect(asked.map((one) => one.label)).toEqual(['project-1', 'project-2']);
    expect(last(Order.Quit)).toBeUndefined();
    asked.forEach((one) => one.saved());
    await settled();
    expect(last(Order.Quit)).toBeDefined();
  });
});

describe('login path cache', () => {
  it('awaits shell resolution on a cold cache and writes login-path.txt', async () => {
    const env: NodeJS.ProcessEnv = { PATH: '/usr/bin' };

    await loadLoginPath(data, env, async (target) => {
      target.PATH = `/opt/homebrew/bin:${target.PATH}`;
    });

    expect(env.PATH).toBe('/opt/homebrew/bin:/usr/bin');
    expect(readFileSync(join(data, 'login-path.txt'), 'utf8')).toBe('/opt/homebrew/bin:/usr/bin');
  });

  it('applies cached PATH immediately without waiting and refreshes in the background', async () => {
    writeFileSync(join(data, 'login-path.txt'), '/cached/bin:/usr/bin', 'utf8');
    const env: NodeJS.ProcessEnv = { PATH: '/usr/bin' };
    let finish: () => void = () => undefined;
    const refreshing = new Promise<void>((resolve) => {
      finish = resolve;
    });

    await loadLoginPath(data, env, async (target) => {
      await refreshing;
      target.PATH = '/fresh/bin:/usr/bin';
    });

    expect(env.PATH).toBe('/cached/bin:/usr/bin');

    finish();
    await vi.waitFor(() => expect(readFileSync(join(data, 'login-path.txt'), 'utf8')).toBe('/fresh/bin:/usr/bin'));
    expect(env.PATH).toContain('/fresh/bin');
  });
});

describe('a folder macOS protects', () => {
  const doorOf = (guarded = shop) => {
    const answer = Promise.withResolvers<FolderAccess>();
    const access: FolderDoor = (dir, asking) => {
      asking();

      return dir === guarded ? answer.promise : Promise.resolve(FolderAccess.Open);
    };

    return { access, answer: answer.resolve };
  };

  it('starts no editor before the answer, says who is asking, then opens', async () => {
    const { access, answer } = doorOf();
    const desk = service({ access });

    desk.hear({ say: 'open', dir: shop });
    await settled();
    expect(hosts).toHaveLength(0);
    expect(last(Order.Launch)).toMatchObject({ why: askingLine(Asker.Feega), waits: true });
    expect(desk.current()).toBe(LAUNCH);

    answer(FolderAccess.Open);
    await settled();
    await up(0, 4100);
    desk.hear({ say: 'loaded', label: desk.projects()[0].label });
    expect(desk.current()).toBe(desk.projects()[0].label);
  });

  it('says how to allow it after a no, and asks again on retry', async () => {
    const { access, answer } = doorOf();
    const desk = service({ access });

    desk.hear({ say: 'open', dir: shop });
    answer(FolderAccess.Denied);
    await settled();

    const [{ label }] = desk.projects();
    expect(hosts).toHaveLength(0);
    expect(last(Order.Launch)).toMatchObject({ why: deniedLine(Asker.Feega), retry: label });
  });

  it.each(['an app', 'only pictures'])('comes back to the home screen with the reason when a folder with %s was opened from there', async (holds) => {
    const pictures = join(data, 'pictures');
    mkdirSync(pictures, { recursive: true });
    const dir = holds === 'an app' ? shop : pictures;
    const { access, answer } = doorOf(dir);
    const desk = service({ access, home });
    desk.hear({ say: 'start', dir: null });
    await settled();
    await up(0, 4100);
    const { label } = last(Order.Navigate) as { label: string };
    desk.hear({ say: 'loaded', label });

    const opening = desk.open(dir);
    await settled();
    expect(desk.current()).toBe(LAUNCH);

    answer(FolderAccess.Denied);
    expect(await opening).toEqual({ ok: false, reason: deniedLine(Asker.Feega) });
    expect(desk.current()).toBe(label);
  });

  it('says the reason when the folder came from the menu, with the home screen in front', async () => {
    const { access, answer } = doorOf();
    const desk = service({ access, home });
    desk.hear({ say: 'start', dir: null });
    await settled();
    await up(0, 4100);
    desk.hear({ say: 'loaded', label: (last(Order.Navigate) as { label: string }).label });

    desk.hear({ say: 'open', dir: shop });
    answer(FolderAccess.Denied);
    await settled();

    expect(last(Order.Say)).toMatchObject({ why: deniedLine(Asker.Feega) });
  });

  it('forgets a folder closed while macOS was asking', async () => {
    const { access, answer } = doorOf();
    const desk = service({ access });
    desk.hear({ say: 'open', dir: shop });
    await settled();

    desk.hear({ say: 'act', label: LAUNCH, act: DeskAct.CloseProject, key: desk.projects()[0].label });
    answer(FolderAccess.Open);
    await settled();

    expect(hosts).toHaveLength(0);
  });
});

describe('a project opened for the phone', () => {
  const project = (name: string) => {
    const dir = join(realpathSync(data), name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), '{"scripts":{"dev":"vite"},"devDependencies":{"vite":"1"}}');

    return dir;
  };
  const known = (...dirs: string[]) => writeFileSync(join(data, 'settings.json'), JSON.stringify({ recents: dirs.map((dir) => ({ dir, at: 1 })) }));
  let busy: string[];

  const started = async (names: string[]) => {
    const front = project('front');
    const dirs = names.map(project);
    known(front, ...dirs);
    busy = [];
    const desk = service({ busy: (root) => busy.includes(root) });
    await opened(desk, front);
    orders = [];

    return { desk, dirs };
  };

  const hostOf = (dir: string) => hosts.filter((host) => host.dir === dir);
  const reach = async (dir: string) => {
    hosts[0].events.onReach(projectKey(dir));
    const running = () => hostOf(dir).filter((one) => !one.stopped);
    await expect.poll(() => running().length > 0 || hosts[0].told.some((at) => at.key === projectKey(dir))).toBe(true);
    const [host] = running();
    host?.events.onUrl(`http://127.0.0.1:${5000 + hosts.indexOf(host)}/`);
    await expect.poll(() => hosts[0].told.filter((at) => at.key === projectKey(dir)).length).toBeGreaterThan(0);

    return hosts[0].told.filter((at) => at.key === projectKey(dir)).at(-1)!;
  };

  it('starts its editor with no window and hands back its address', async () => {
    const { desk, dirs } = await started(['other']);
    const current = desk.current();

    const at = await reach(dirs[0]);

    expect(at).toEqual({ key: projectKey(dirs[0]), url: 'http://127.0.0.1:5001/', secret: 'secret-2' });
    expect(orders.filter((order) => order.do === Order.Window || order.do === Order.Navigate || order.do === Order.Show)).toEqual([]);
    expect(desk.current()).toBe(current);
    expect(desk.projects()).toHaveLength(1);
  });

  it('asks it to leave the site alone until its page is shown', async () => {
    const { dirs } = await started(['other']);

    await reach(dirs[0]);

    expect(hosts.map((host) => host.site)).toEqual([Site.Now, Site.Later]);
  });

  it('leaves the site alone for an open tab that is not on screen, until it is shown', async () => {
    const { desk, dirs } = await started(['other']);
    desk.hear({ say: 'open', dir: dirs[0] });
    await settled();
    hostOf(dirs[0])[0].events.onExit('broke', {} as never);
    desk.hear({ say: 'open', dir: hosts[0].dir });
    await settled();
    orders = [];

    await reach(dirs[0]);

    expect(hostOf(dirs[0]).at(-1)!.site).toBe(Site.Later);
    expect(orders.filter((order) => order.do === Order.Navigate && 'url' in order && order.url.includes(':5002'))).toEqual([]);

    desk.hear({ say: 'open', dir: dirs[0] });
    await settled();

    expect(last(Order.Navigate)).toMatchObject({ url: 'http://127.0.0.1:5002/' });
  });

  it('opens the folder of the chats with no project too', async () => {
    const { desk } = await started([]);
    const free = freeFolder(realpathSync(data));
    mkdirSync(free, { recursive: true });

    const at = await reach(free);

    expect(at.url).not.toBeNull();
    expect(desk.projects()).toHaveLength(1);
  });

  it('takes only a folder in the recents', async () => {
    const { desk } = await started([]);

    const at = await reach(project('stranger'));

    expect(at.url).toBeNull();
    expect(hosts).toHaveLength(1);
    expect(desk.projects()).toHaveLength(1);
  });

  it('gives the person the same process when they open it', async () => {
    const { desk, dirs } = await started(['other']);
    await reach(dirs[0]);

    desk.hear({ say: 'open', dir: dirs[0] });
    await settled();

    expect(hostOf(dirs[0])).toHaveLength(1);
    expect(orders.filter((order) => order.do === Order.Window)).toHaveLength(1);
    expect(last(Order.Navigate)).toMatchObject({ url: 'http://127.0.0.1:5001/' });
    expect(desk.projects().map((one) => one.dir)).toContain(dirs[0]);
  });

  it('closes after ten idle minutes, never while connected or working', async () => {
    const { desk, dirs } = await started(['other']);
    await reach(dirs[0]);
    const [host] = hostOf(dirs[0]);

    host.events.onPeers(1);
    desk.look(0);
    desk.look(IDLE_CLOSE_MS);
    host.events.onPeers(0);
    busy = [dirs[0]];
    desk.look(IDLE_CLOSE_MS);
    desk.look(IDLE_CLOSE_MS * 2);
    expect(host.stopped).toBe(false);

    busy = [];
    desk.look(IDLE_CLOSE_MS * 2);
    desk.look(IDLE_CLOSE_MS * 3);
    await settled();
    expect(host.stopped).toBe(true);
  });

  it('holds three at once: the least used idle one closes for a fourth', async () => {
    const { desk, dirs } = await started(['a', 'b', 'c', 'd']);
    let now = 1000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    for (const dir of dirs.slice(0, BEHIND_LIMIT)) {
      await reach(dir);
      now += 1000;
    }
    now += 60_000;

    await reach(dirs[3]);

    expect(dirs.map((dir) => hostOf(dir)[0].stopped)).toEqual([true, false, false, false]);
    vi.restoreAllMocks();
  });

  it('makes a fourth wait while all three work', async () => {
    const { dirs } = await started(['a', 'b', 'c', 'd']);
    for (const dir of dirs.slice(0, BEHIND_LIMIT)) {
      await reach(dir);
    }
    busy = dirs.slice(0, BEHIND_LIMIT);

    const at = await reach(dirs[3]);

    expect(at.url).toBeNull();
    expect(hostOf(dirs[3])).toEqual([]);
  });
});

describe('the sidebar on an owner device', () => {
  it('is the state the windows get, and obeys what the device asks', async () => {
    writeFileSync(join(shop, 'package.json'), '{"scripts":{"dev":"vite"},"devDependencies":{"vite":"1"}}');
    writeChats(shop, ['one']);
    const sent: any[] = [];
    const desk = service({
      home,
      start: async (dir, port, events) => {
        hosts.push({ dir: dir ?? '', port, events, stopped: false, given: [], told: [] });

        return { pid: 1, give: () => undefined, secret: 's', reached: () => undefined, sidebar: (news: unknown) => void sent.push(news), stop: async () => undefined };
      }
    });
    await opened(desk, shop);

    hosts[0].events.onDeskAct?.({ act: DeskAct.ChatRail, key: JSON.stringify({ op: 'pin', id: 'one' }) });
    await settled();

    expect(sent.at(-1).desk.chats.map((row: { chat: string }) => row.chat)).toEqual(['one']);
    expect(sent.at(-1).desk.chatRail.pins).toEqual(['one']);
  });
});

describe('the chats in the sidebar', () => {
  it('holds a wanted chat until the page asks, then pushes it at once when ready', async () => {
    writeChats(shop, ['one']);
    const desk = service();
    await opened(desk, shop);
    orders = [];

    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.Switch, key: 'project-1', chat: 'one' });
    expect(orders.filter((order) => order.do === Order.Push && order.event === 'open-chat')).toHaveLength(0);
    expect(desk.takeChat('project-1')).toBe('one');

    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.Switch, key: 'project-1', chat: 'one' });
    expect(orders.filter((order) => order.do === Order.Push && order.event === 'open-chat')).toMatchObject([{ label: 'project-1', payload: 'one' }]);
  });

  const addChat = (desk: ReturnType<typeof service>, key: string, chat: string) => desk.hear({ say: 'act', label: 'project-1', act: DeskAct.AddChat, key, chat });
  const pushedAdds = () => orders.filter((order) => order.do === Order.Push && order.event === 'add-chat');

  it('hands add chat to an open project at once when its page has taken its asks', async () => {
    writeChats(blog, ['two']);
    const desk = service();
    await opened(desk, blog);
    await opened(desk, shop);
    desk.takeTab('project-1');
    orders = [];

    addChat(desk, 'project-1', 'two');
    await settled();

    expect(pushedAdds()).toMatchObject([{ label: 'project-1', payload: 'two' }]);
    expect(desk.takeTab('project-1')).toEqual([]);
  });

  it('holds add chat for a project that is not open yet, taken once', async () => {
    writeChats(blog, ['two']);
    settingsStore(data).visit(blog);
    const desk = service();
    await opened(desk, shop);
    orders = [];

    addChat(desk, blog, 'two');
    await settled();

    expect(desk.projects().map((project) => project.dir)).toEqual([shop, blog]);
    expect(pushedAdds()).toHaveLength(0);
    expect(desk.takeTab('project-2')).toEqual([{ act: DeskAct.AddChat, tab: 'two' }]);
    expect(desk.takeTab('project-2')).toEqual([]);
  });

  it('opens nothing and hands nothing when the chat to add to is gone', async () => {
    writeChats(blog, ['two']);
    settingsStore(data).visit(blog);
    const desk = service();
    await opened(desk, shop);
    orders = [];

    addChat(desk, blog, 'gone');
    await settled();

    expect(hosts).toHaveLength(1);
    expect(pushedAdds()).toHaveLength(0);
    expect(desk.takeTab('project-1')).toEqual([]);
  });

  it('lists an empty chat that is on screen with another', async () => {
    writeChats(shop, ['one', 'blank']);
    const index = join(shop, '.feega', 'chats', 'index.json');
    const rows = JSON.parse(readFileSync(index, 'utf8'));
    writeFileSync(index, JSON.stringify({ ...rows, blank: { ...rows.blank, title: '' } }));
    const desk = service();
    await opened(desk, shop);
    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.ToggleRail, key: '' });
    orders = [];

    desk.hear({ say: 'summary', label: 'project-1', working: false, waiting: 0, editing: false, chats: ['blank', 'one'] });
    await new Promise((done) => setTimeout(done, 600));
    const state = last(Order.State) as { state: { chats: { chat: string }[] } };

    expect(state.state.chats.map((row) => row.chat)).toContain('blank');
  });

  it('leaves the project where it was when the wanted chat is gone', async () => {
    writeChats(blog, ['two']);
    settingsStore(data).visit(blog);
    const desk = service();
    await opened(desk, shop);
    orders = [];

    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.Switch, key: blog, chat: 'gone' });
    await settled();

    expect(desk.current()).toBe('project-1');
    expect(hosts).toHaveLength(1);
    expect(last(Order.Show)).toBeUndefined();
  });

  it('drops a picked chat that disappeared from the index', async () => {
    writeChats(shop, ['one']);
    const desk = service();
    await opened(desk, shop);
    writeChats(shop, []);

    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.Switch, key: 'project-1', chat: 'one' });
    await settled();
    const state = last(Order.State) as { state: { chats: unknown[] } };

    expect(state.state.chats).toEqual([]);
  });

  it('finds a wanted chat through a symlinked folder', async () => {
    writeChats(shop, ['one']);
    const link = join(data, 'shop-link');
    symlinkSync(shop, link);
    settingsStore(data).visit(link);
    const desk = service();
    await opened(desk, shop);

    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.Switch, key: link, chat: 'one' });
    await settled();
    const openedLink = desk.projects().find((project) => project.dir === link);

    expect(openedLink).toBeDefined();
    expect(desk.takeChat(openedLink!.label)).toBe('one');
  });

  it('does not treat the home spare as ready for chats', async () => {
    writeChats(shop, ['one', 'two']);
    const { desk, label } = await atHome();

    expect(desk.takeChat(label)).toBeNull();
    expect(await desk.open(shop)).toEqual({ ok: true });
    await settled();
    orders = [];

    desk.hear({ say: 'act', label, act: DeskAct.Switch, key: label, chat: 'two' });

    expect(orders.filter((order) => order.do === Order.Push && order.event === 'open-chat')).toEqual([]);
    expect(desk.takeChat(label)).toBe('two');
    expect(desk.takeChat(label)).toBeNull();
  });

  it('remembers the sidebar open in the desktop settings', async () => {
    const desk = service();
    await opened(desk, shop);
    expect(last(Order.State)).toMatchObject({ state: { railOpen: false, railWidth: 288 } });

    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.ToggleRail, key: '' });
    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.SetRailWidth, key: '360' });

    expect(last(Order.State)).toMatchObject({ label: 'project-1', state: { railOpen: true, railWidth: 360 } });
    expect(saved().railOpen).toBe(true);
    expect(saved().railWidth).toBe(360);
    const again = service();
    await opened(again, shop);
    expect(last(Order.State)).toMatchObject({ state: { railOpen: true, railWidth: 360 } });
  });

  it('keeps the project selection in the state and brings forward a selected project', async () => {
    const desk = service();
    await opened(desk, shop);
    await opened(desk, blog);
    const shopKey = desk.projects()[0]!.label;
    const blogKey = desk.projects()[1]!.label;

    desk.hear({ say: 'act', label: desk.current()!, act: DeskAct.FilterOnly, key: shopKey });
    await settled();
    const state = last(Order.State) as { state: { filter: { keys: string[] } } };

    expect(state.state.filter.keys).toEqual([shopKey]);
    expect(desk.current()).toBe(shopKey);
    expect(saved().projectFilter.keys).toEqual([shopKey]);
    expect(blogKey).not.toBe(shopKey);
  });

  it('adds a project brought forward from outside the selection', async () => {
    const desk = service();
    await opened(desk, shop);
    await opened(desk, blog);
    const [shopKey, blogKey] = desk.projects().map((project) => project.label);

    desk.hear({ say: 'act', label: desk.current()!, act: DeskAct.FilterOnly, key: shopKey! });
    desk.hear({ say: 'act', label: desk.current()!, act: DeskAct.Switch, key: blogKey! });
    await settled();

    expect(desk.current()).toBe(blogKey);
    expect(saved().projectFilter.keys).toEqual([shopKey!, blogKey!]);
  });

  it('saves a named selection by folder and skips a folder that is gone', async () => {
    const desk = service();
    await opened(desk, shop);
    await opened(desk, blog);
    const [shopKey, blogKey] = desk.projects().map((project) => project.label);

    desk.hear({ say: 'act', label: desk.current()!, act: DeskAct.FilterOnly, key: shopKey! });
    desk.hear({ say: 'act', label: desk.current()!, act: DeskAct.FilterToggle, key: blogKey! });
    desk.hear({ say: 'act', label: desk.current()!, act: DeskAct.FilterSave, key: 'work' });
    await settled();

    expect(saved().projectSelections).toEqual([{ name: 'work', folders: [shop, blog] }]);

    rmSync(blog, { recursive: true, force: true });
    desk.hear({ say: 'act', label: desk.current()!, act: DeskAct.FilterAll, key: '' });
    desk.hear({ say: 'act', label: desk.current()!, act: DeskAct.FilterNamed, key: 'work' });
    await settled();
    const state = last(Order.State) as { state: { filter: { keys: string[]; name: string | null } } };

    expect(state.state.filter).toMatchObject({ keys: [shopKey], name: 'work' });
  });

  it('leaves the selection when its last project closes and goes back to all', async () => {
    const desk = service();
    await opened(desk, shop);
    await opened(desk, blog);
    const shopKey = desk.projects()[0]!.label;

    desk.hear({ say: 'act', label: desk.current()!, act: DeskAct.FilterOnly, key: shopKey });
    await settled();
    desk.hear({ say: 'act', label: desk.current()!, act: DeskAct.CloseProject, key: shopKey });
    await settled();

    expect(saved().projectFilter.keys).toEqual([]);
    expect(desk.current()).toBe(desk.projects()[0]?.label);
  });

  it('recovers the selection by folder when open project labels move on restart', async () => {
    const store = settingsStore(data);
    store.remember([shop, blog], blog);
    store.setProjectFilter({ keys: ['project-1'], folders: [blog], name: null });
    const desk = service({ store });
    desk.hear({ say: 'start', dir: null });
    await settled();

    expect(saved().projectFilter).toEqual({ keys: ['project-2'], folders: [blog], name: null });
  });

  it('keeps the name of a saved selection when a folder opens at start', async () => {
    const store = settingsStore(data);
    store.setProjectSelections([{ name: 'work', folders: [shop] }]);
    store.setProjectFilter({ keys: ['project-1'], folders: [shop], name: 'work' });
    const desk = service({ store, home });
    desk.rest();
    await settled();
    await up(0, 4100);
    const { label } = last(Order.Navigate) as { label: string };
    desk.hear({ say: 'loaded', label });
    desk.hear({ say: 'start', dir: shop });
    await vi.waitFor(() => expect(desk.projects()).toHaveLength(1));

    expect(saved().projectFilter).toMatchObject({ keys: [desk.projects()[0]!.label], folders: [shop], name: 'work' });
  });

  it('saves a chat rail change and broadcasts it to every open project', async () => {
    const desk = service();
    await opened(desk, shop);
    await opened(desk, blog);
    orders = [];

    desk.hear({ say: 'act', label: desk.current()!, act: DeskAct.ChatRail, key: JSON.stringify({ op: 'pin', id: 'one' }) });
    await settled();

    expect(saved().chatRail.pins).toEqual(['one']);
    const states = orders.filter((order) => order.do === Order.State) as { label: string; state: { chatRail: { pins: string[] } } }[];
    expect(new Set(states.map((order) => order.label))).toEqual(new Set(['project-1', 'project-2']));
    expect(states.every((order) => order.state.chatRail.pins[0] === 'one')).toBe(true);
  });

  it('makes no group from the chats on screen', async () => {
    const desk = service();
    await opened(desk, shop);
    desk.hear({ say: 'summary', label: 'project-1', working: false, waiting: 0, editing: false, chats: ['one', 'two'] });
    await settled();

    expect(saved().chatRail?.groups ?? []).toEqual([]);
  });

  it('pushes no state when nothing changed', async () => {
    writeChats(shop, ['one']);
    const desk = service();
    await opened(desk, shop);
    const before = orders.filter((order) => order.do === Order.State).length;

    desk.refresh();
    desk.hear({ say: 'summary', label: 'project-1', working: false, waiting: 0, editing: false });
    await settled();

    expect(orders.filter((order) => order.do === Order.State)).toHaveLength(before);
  });

  it('remembers the tabs of every project and shows them for a project not woken yet', async () => {
    const first = service();
    await opened(first, shop);
    await opened(first, blog);
    const remembered = [{ id: 'home', title: 'Home', closable: true, kind: 'page' }];
    first.hear({ say: 'views', label: 'project-1', tabs: remembered, active: 'home', branch: 'main', mainBranch: 'main' });
    await first.close();
    expect(saved().projectTabs[shop]).toMatchObject({ tabs: remembered, active: 'home' });
    hosts = [];
    orders = [];

    const second = service();
    second.hear({ say: 'start', dir: null });
    await settled();
    await up(0, 4101);
    second.hear({ say: 'loaded', label: 'project-2' });
    const state = last(Order.State) as { state: { projects: { key: string; tabs?: { id: string }[] }[] } };

    expect(state.state.projects.find((project) => project.key === 'project-1')?.tabs?.map((tab) => tab.id)).toEqual(['home']);
  });

  it('closes a tab of a project not woken yet at once, without waking it', async () => {
    const store = settingsStore(data);
    store.setTabs(shop, {
      tabs: [
        { id: 'home', title: 'Home', closable: true, kind: 'page' },
        { id: 'about', title: 'About', closable: true, kind: 'page' }
      ],
      active: 'home'
    });
    store.remember([shop, blog], blog);
    const desk = service({ store });
    desk.hear({ say: 'start', dir: null });
    await settled();
    await up(0, 4101);
    desk.hear({ say: 'loaded', label: 'project-2' });
    const before = hosts.length;

    desk.hear({ say: 'act', label: 'project-2', act: DeskAct.CloseTab, key: 'project-1', tab: 'about' });
    await settled();

    expect(hosts).toHaveLength(before);
    expect(saved().projectTabs[shop]).toMatchObject({ tabs: [{ id: 'home' }], active: 'home' });
  });

  it('holds tab actions again while an editor reloads', async () => {
    const desk = service();
    await opened(desk, shop);
    desk.takeTab('project-1');
    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.ShowTab, key: 'project-1', tab: 'home' });
    expect(last(Order.Push)).toMatchObject({ event: 'show-tab', payload: 'home' });
    orders = [];

    await desk.reload();
    desk.hear({ say: 'act', label: 'project-1', act: DeskAct.ShowTab, key: 'project-1', tab: 'about' });

    expect(orders.filter((order) => order.do === Order.Push && order.event === 'show-tab')).toEqual([]);
    expect(desk.takeTab('project-1')).toEqual([{ act: DeskAct.ShowTab, tab: 'about' }]);
  });

  it('forwards every summary field to the state', async () => {
    writeChats(shop, ['one', 'two']);
    const desk = service();
    await opened(desk, shop);
    desk.hear({ say: 'summary', label: 'project-1', working: true, waiting: 2, editing: true, publishMark: PublishMark.Running, publishDisabled: true, canPublish: true, hasGit: true, workingChats: ['one'], waitingChats: ['two'] });
    await new Promise((done) => setTimeout(done, 600));
    const state = last(Order.State) as { state: { projects: { key: string; waiting: number; publishMark?: PublishMark; publishDisabled?: boolean; canPublish?: boolean; hasGit?: boolean }[]; chats: { chat: string; state: string }[] } };

    expect(state.state.projects.find((project) => project.key === 'project-1')).toMatchObject({ waiting: 2, publishMark: PublishMark.Running, publishDisabled: true, canPublish: true, hasGit: true });
    expect(state.state.chats.find((row) => row.chat === 'one')?.state).toBe('working');
    expect(state.state.chats.find((row) => row.chat === 'two')?.state).toBe('waiting');
  });

  it('keeps the bridge and Rust summary fields equal to DeskSummary', () => {
    const bridge = readFileSync(new URL('../src/bridge.js', import.meta.url), 'utf8');
    const rust = readFileSync(new URL('../src/desk.rs', import.meta.url), 'utf8');
    const bridgeSummary = bridge.split('\n').find((line) => line.includes('summary:')) ?? '';
    const rustStart = rust.indexOf('pub fn desk_summary');
    const rustSummary = rust.slice(rustStart, rust.indexOf('desk.tell', rustStart));

    expect(summaryCoversDesk).toBe(true);
    SUMMARY_FIELDS.forEach((field) => {
      expect(bridgeSummary).toContain(field);
      expect(rustSummary).toContain(`${snakeOf(field)}:`);
    });
  });
});
