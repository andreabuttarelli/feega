import { mkdirSync, mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type FakeView = { visible: boolean; paint: () => void };

const made = vi.hoisted(() => ({ views: [] as FakeView[], urls: 0 }));

vi.mock('./cli-process', () => ({
  startCli: async (_root: string, _pids: unknown, _options: unknown, events: { onUrl: (url: string) => void }) => {
    queueMicrotask(() => events.onUrl(`http://127.0.0.1:${4000 + ++made.urls}/`));

    return { pid: 1, secret: 'secret', give: () => undefined, reached: () => undefined, stop: async () => undefined };
  }
}));
vi.mock('./cli-electron', () => ({ electronShell: () => ({}) }));
vi.mock('./app-tree', () => ({ projectRootAt: async (dir: string) => dir }));
vi.mock('electron', () => ({
  app: { isPackaged: false, getPath: () => '' },
  session: { defaultSession: { webRequest: { onBeforeRequest: () => undefined }, on: () => undefined, setPermissionRequestHandler: () => undefined, setPermissionCheckHandler: () => undefined } },
  webFrameMain: undefined,
  WebContentsView: class {
    visible = false;
    paint: () => void = () => undefined;
    webContents = { id: 1, focus() {}, ipc: { on() {} }, on() {}, close() {}, setWindowOpenHandler() {}, loadURL: () => Promise.resolve(), send() {}, executeJavaScript: () => new Promise<void>((done) => (this.paint = done)) };
    constructor() {
      made.views.push(this);
    }
    setBackgroundColor() {}
    setVisible(on: boolean) {
      this.visible = on;
    }
    setBounds() {}
  }
}));

const folder = (name: string) => {
  const dir = join(realpathSync(mkdtempSync(join(tmpdir(), 'feega-switch-'))), name);
  mkdirSync(dir);

  return dir;
};

const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

const host = async (...names: string[]) => {
  const { tabHost } = await import('./tabs');
  const stack: FakeView[] = [];
  const addChildView = (view: FakeView) => {
    stack.includes(view) && stack.splice(stack.indexOf(view), 1);
    stack.push(view);
  };
  const window = { on: () => undefined, getContentSize: () => [800, 600], contentView: { addChildView, removeChildView: () => undefined }, isDestroyed: () => false };
  const tabs = tabHost(window as never, () => undefined, {} as never, { options: () => ({}) as never, opened: () => undefined, closed: () => undefined, log: () => undefined, recents: () => [], busy: () => false } as never);
  for (const name of names) {
    await tabs.open(folder(name));
    await settle(1000);
  }
  const ids = tabs.list().map((tab) => tab.id);
  const onTop = () => made.views.indexOf(stack.filter((view) => view.visible).at(-1)!);

  return { tabs, ids, onTop };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  made.views = [];
});

describe('going to another open project', () => {
  it('keeps the old view on top until the new one has painted', async () => {
    const { tabs, ids, onTop } = await host('one', 'two');

    tabs.activate(ids[0]!);

    expect(made.views.map((view) => view.visible)).toEqual([true, true]);
    expect(onTop()).toBe(1);

    made.views[0]!.paint();
    await settle();

    expect(made.views.map((view) => view.visible)).toEqual([true, false]);
  });

  it('shows only the last project when switching fast', async () => {
    const { tabs, ids, onTop } = await host('one', 'two', 'three');

    tabs.activate(ids[0]!);
    tabs.activate(ids[1]!);
    made.views[0]!.paint();
    await settle();

    expect(onTop()).toBe(2);

    made.views[1]!.paint();
    await settle();

    expect(made.views.map((view) => view.visible)).toEqual([false, true, false]);
  });

  it('goes back at once to the view that still covers', async () => {
    const { tabs, ids } = await host('one', 'two');

    tabs.activate(ids[0]!);
    tabs.activate(ids[1]!);
    await settle(1000);

    expect(made.views.map((view) => view.visible)).toEqual([false, true]);
  });
});
