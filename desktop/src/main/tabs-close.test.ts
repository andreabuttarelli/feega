import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyFilter, type FilterProject, type ProjectFilterState } from '../../../inspect/src/webview/project-filter';
import { frontOf } from './desk-filter';

const cli = vi.hoisted(() => ({ started: [] as any[] }));

vi.mock('./cli-process', () => ({
  startCli: async (root: string, _pids: unknown, _options: unknown, events: any) => {
    const one = { root, events, stopped: false, inboxes: 0 };
    cli.started.push(one);
    queueMicrotask(() => events.onUrl(`http://127.0.0.1:${4000 + cli.started.length}/`));

    return { pid: 1, secret: `secret-${cli.started.length}`, give: () => undefined, reached: () => undefined, inbox: () => void (one.inboxes += 1), stop: async () => void (one.stopped = true) };
  }
}));
vi.mock('./cli-electron', () => ({ electronShell: () => ({}) }));
vi.mock('./app-tree', () => ({ projectRootAt: async (dir: string) => dir }));
vi.mock('electron', () => ({
  app: { isPackaged: false, getPath: () => '' },
  powerSaveBlocker: {},
  session: { defaultSession: { webRequest: { onBeforeRequest: () => undefined }, on: () => undefined, setPermissionRequestHandler: () => undefined, setPermissionCheckHandler: () => undefined } },
  webFrameMain: undefined,
  WebContentsView: class {
    webContents = { id: 1, focus() {}, ipc: { on() {} }, on() {}, close() {}, setWindowOpenHandler() {}, loadURL: () => Promise.resolve(), send() {}, executeJavaScript: () => Promise.resolve() };
    setBackgroundColor() {}
    setVisible() {}
    setBounds() {}
  }
}));

const settle = () => vi.advanceTimersByTimeAsync(50);

const openHost = async (pickNext: (ids: string[]) => ReturnType<typeof frontOf>) => {
  const { tabHost } = await import('./tabs');
  const window = { on: () => undefined, getContentSize: () => [800, 600], contentView: { addChildView: () => undefined, removeChildView: () => undefined }, isDestroyed: () => false };

  return tabHost(window as never, () => undefined, {} as never, {
    options: () => ({}) as never,
    opened: () => undefined,
    closed: () => undefined,
    log: () => undefined,
    reloadWanted: async () => false,
    recents: () => [],
    busy: () => false,
    pickNext
  } as never);
};

let data: string;
let shop: string;
let blog: string;
let docs: string;

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  cli.started = [];
  data = mkdtempSync(join(tmpdir(), 'feega-tabs-close-'));
  shop = join(data, 'shop');
  blog = join(data, 'blog');
  docs = join(data, 'docs');
  mkdirSync(shop);
  mkdirSync(blog);
  mkdirSync(docs);
});

afterEach(() => {
  vi.useRealTimers();
  rmSync(data, { recursive: true, force: true });
});

describe('quitting', () => {
  it('sends no shorter Inbox to the projects that are still closing', async () => {
    const tabs = await openHost(() => null);
    void tabs.open(shop);
    void tabs.open(blog);
    await settle();
    const before = cli.started.map((one) => one.inboxes);
    void tabs.closeAll();
    tabs.inbox({ kind: 'inbox-rows', projects: [], taken: [] } as never);

    expect(cli.started).toHaveLength(2);
    expect(cli.started.map((one) => one.inboxes)).toEqual(before);
  });
});

describe('closing the active tab', () => {
  it('opens the selected recent project instead of activating an unselected open one', async () => {
    let filter: ProjectFilterState = emptyFilter();
    let projects: FilterProject[] = [];
    const host = await openHost((ids) => frontOf(filter, projects, (key) => ids.includes(key), () => true));
    await host.open(shop);
    await settle();
    await host.open(blog);
    await settle();
    const [first, second] = host.list();
    host.activate(first.id);
    filter = { keys: [docs], folders: [docs], name: null };
    projects = [
      { key: first.id, name: 'shop', folder: shop, at: 0, kind: 'open' },
      { key: second.id, name: 'blog', folder: blog, at: 0, kind: 'open' },
      { key: docs, name: 'docs', folder: docs, at: 1, kind: 'recent' }
    ];

    await host.close(first.id);
    await settle();

    const opened = host.list().find((tab) => tab.dir === docs);
    expect(opened).toBeDefined();
    expect(host.active()).toBe(opened!.id);
  });
});
