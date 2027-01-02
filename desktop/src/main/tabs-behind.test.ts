import { mkdirSync, mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { projectKey } from '../../../inspect/src/host/phone/elsewhere';
import { IDLE_CLOSE_MS } from './behind';

const cli = vi.hoisted(() => ({ started: [] as any[] }));

vi.mock('./cli-process', () => ({
  startCli: async (root: string, _pids: unknown, _options: unknown, events: any) => {
    const one = { root, events, answers: [] as any[], stopped: false };
    cli.started.push(one);
    queueMicrotask(() => events.onUrl(`http://127.0.0.1:${4000 + cli.started.length}/`));

    return { pid: 1, secret: `secret-${cli.started.length}`, give: () => undefined, reached: (at: unknown) => void one.answers.push(at), stop: async () => void (one.stopped = true) };
  }
}));
vi.mock('./cli-electron', () => ({ electronShell: () => ({}) }));
vi.mock('./app-tree', () => ({ projectRootAt: async (dir: string) => dir }));
vi.mock('electron', () => ({
  app: { isPackaged: false, getPath: () => '' },
  session: { defaultSession: { webRequest: { onBeforeRequest: () => undefined }, on: () => undefined, setPermissionRequestHandler: () => undefined, setPermissionCheckHandler: () => undefined } },
  webFrameMain: undefined,
  WebContentsView: class {
    webContents = { id: 1, focus() {}, ipc: { on() {} }, on() {}, close() {}, setWindowOpenHandler() {}, loadURL: () => Promise.resolve(), send() {}, executeJavaScript: () => Promise.resolve() };
    setBackgroundColor() {}
    setVisible() {}
    setBounds() {}
  }
}));

const folder = (name: string) => {
  const dir = join(realpathSync(mkdtempSync(join(tmpdir(), 'feega-behind-'))), name);
  mkdirSync(dir);

  return dir;
};

let here: string;
let there: string;
let recents: string[];
let working: boolean;

const settle = () => vi.advanceTimersByTimeAsync(1000);

const host = async () => {
  const { tabHost } = await import('./tabs');
  const remembered: string[][] = [];
  const window = { on: () => undefined, getContentSize: () => [800, 600], contentView: { addChildView: () => undefined, removeChildView: () => undefined }, isDestroyed: () => false };
  const tabs = tabHost(window as never, () => undefined, {} as never, { options: () => ({}) as never, opened: (dirs) => void remembered.push(dirs), closed: () => undefined, log: () => undefined, recents: () => recents, busy: () => working } as never);
  await tabs.open(here);
  await settle();
  const ask = async (dir: string) => (cli.started[0].events.onReach(projectKey(dir)), await settle());

  return { tabs, ask, remembered };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  cli.started = [];
  here = folder('here');
  there = folder('there');
  recents = [here, there];
  working = false;
});

describe('a project opened for the phone', () => {
  it('opens without changing the current tab and hands back its address', async () => {
    const { tabs, ask, remembered } = await host();
    const current = tabs.active();

    await ask(there);

    expect(tabs.active()).toBe(current);
    expect(tabs.list().map((tab) => tab.dir)).toEqual([here, there]);
    expect(cli.started[0].answers).toEqual([{ key: projectKey(there), url: 'http://127.0.0.1:4002/', secret: 'secret-2' }]);
    expect(remembered.at(-1)).toEqual([here]);
  });

  it('uses the tab that is already open', async () => {
    const { tabs, ask } = await host();
    await ask(there);
    await ask(there);

    expect(cli.started).toHaveLength(2);
    expect(tabs.list()).toHaveLength(2);
    expect(cli.started[0].answers).toHaveLength(2);
  });

  it('refuses a folder that is not in the recents', async () => {
    recents = [here];
    const { ask } = await host();

    await ask(there);

    expect(cli.started).toHaveLength(1);
    expect(cli.started[0].answers).toEqual([{ key: projectKey(there), url: null, secret: '' }]);
  });

  it('closes after ten idle minutes, not while working or connected', async () => {
    const { tabs, ask } = await host();
    await ask(there);

    cli.started[1].events.onPeers(1);
    await vi.advanceTimersByTimeAsync(2 * IDLE_CLOSE_MS);
    expect(tabs.list()).toHaveLength(2);

    cli.started[1].events.onPeers(0);
    working = true;
    await vi.advanceTimersByTimeAsync(2 * IDLE_CLOSE_MS);
    expect(tabs.list()).toHaveLength(2);

    working = false;
    await vi.advanceTimersByTimeAsync(IDLE_CLOSE_MS + 60_000);
    expect(tabs.list().map((tab) => tab.dir)).toEqual([here]);
  });

  it('is theirs once the person goes to it', async () => {
    const { tabs, ask } = await host();
    await ask(there);
    tabs.activate(tabs.list()[1].id);

    await vi.advanceTimersByTimeAsync(2 * IDLE_CLOSE_MS);
    tabs.forget(there);

    expect(tabs.list()).toHaveLength(2);
  });

  it('closes at once when it leaves the recents', async () => {
    const { tabs, ask } = await host();
    await ask(there);

    tabs.forget(there);
    await settle();

    expect(tabs.list().map((tab) => tab.dir)).toEqual([here]);
  });
});
