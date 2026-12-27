import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CliEvents, CliOptions } from './cli-process';
import { TabStatus } from './types';

type Started = { options: CliOptions; events: CliEvents };

const fake = vi.hoisted(() => ({
  listeners: new Map<string, (...args: unknown[]) => void>(),
  started: [] as unknown[],
  loaded: [] as string[],
  scripts: [] as string[],
  crashed: 0
}));

vi.mock('./cli-process', () => ({
  startCli: async (_dir: string, _pids: unknown, options: unknown, events: unknown) => {
    fake.started.push({ options, events });

    return { stop: async () => undefined };
  }
}));

vi.mock('electron', () => ({
  app: { isPackaged: false, getPath: () => '' },
  powerSaveBlocker: {},
  session: { defaultSession: { webRequest: { onBeforeRequest: () => undefined }, on: () => undefined, setPermissionRequestHandler: () => undefined, setPermissionCheckHandler: () => undefined } },
  webFrameMain: undefined,
  WebContentsView: class {
    webContents = {
      id: 1,
      ipc: { on: () => undefined },
      on: (event: string, listener: (...args: unknown[]) => void) => void fake.listeners.set(event, listener),
      close: () => undefined,
      setWindowOpenHandler: () => undefined,
      loadURL: async (url: string) => void fake.loaded.push(url),
      forcefullyCrashRenderer: () => void (fake.crashed += 1),
      executeJavaScript: async (script: string) => void fake.scripts.push(script),
      send: () => undefined
    };

    setBackgroundColor() {}

    setVisible() {}

    setBounds() {}
  }
}));

const URL_READY = 'http://127.0.0.1:4100/';
const RESTARTS = 3;
const settled = () => new Promise((resolve) => setTimeout(resolve, 20));
const run = (at: number) => fake.started.at(at) as Started;

async function opened(reloadWanted: (signal: AbortSignal) => Promise<boolean> = async () => false) {
  const { tabHost } = await import('./tabs');
  const window = { on: () => undefined, getContentSize: () => [800, 600], contentView: { addChildView: () => undefined, removeChildView: () => undefined }, isDestroyed: () => false };
  const logged: string[] = [];
  const host = tabHost(window as never, () => undefined, {} as never, {
    options: () => ({ editorPort: 0, cloud: false }),
    opened: () => undefined,
    closed: () => undefined,
    reloadWanted,
    log: (event: string) => void logged.push(event)
  });
  const dir = mkdtempSync(join(tmpdir(), 'feega-exit-'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ scripts: { dev: 'vite' }, dependencies: { vite: '5' } }));
  await host.open(dir);
  run(0).events.onUrl(URL_READY);
  await settled();

  return { host, logged, tab: () => host.list()[0] };
}

beforeEach(() => {
  vi.resetModules();
  fake.listeners.clear();
  fake.started.length = 0;
  fake.loaded.length = 0;
  fake.scripts.length = 0;
  fake.crashed = 0;
});

describe('when the host behind an open editor exits', () => {
  it('starts it again on the same port and shows the editor when it is back', async () => {
    const { tab, logged } = await opened();

    run(0).events.onExit('Error: no such view');
    await settled();

    expect(tab().status).toBe(TabStatus.Starting);
    expect(fake.started).toHaveLength(2);
    expect(run(1).options.editorPort).toBe(4100);
    expect(logged).toContain('host-exit');

    run(1).events.onUrl(URL_READY);
    await settled();

    expect(tab().status).toBe(TabStatus.Ready);
    expect(fake.loaded).toEqual([URL_READY, URL_READY]);
  });

  it('lets the open page hand over what it held before loading it again', async () => {
    await opened();
    run(0).events.onExit('');
    await settled();

    run(1).events.onUrl(URL_READY);
    await settled();

    expect(fake.scripts.at(-1)).toContain('data-host');
  });

  it('says so instead of starting it again forever', async () => {
    const { tab } = await opened();

    for (let i = 0; i < RESTARTS; i++) {
      run(-1).events.onExit('Error: no such view');
      await settled();
      run(-1).events.onUrl(URL_READY);
      await settled();
    }
    run(-1).events.onExit('Error: no such view');
    await settled();

    expect(fake.started).toHaveLength(RESTARTS + 1);
    expect(tab().status).toBe(TabStatus.Failed);
    expect(tab().message).toBe('Feega keeps stopping on this project. Your saved edits are in your files. Retry, or see why in the log.');
  });

  it('does not start a closed project again', async () => {
    const { host, tab } = await opened();
    await host.close(tab().id);

    run(0).events.onExit('');
    await settled();

    expect(fake.started).toHaveLength(1);
  });
});

describe('when the editor itself dies', () => {
  it('loads it again after its process is gone', async () => {
    const { logged } = await opened();

    fake.listeners.get('render-process-gone')?.({}, { reason: 'crashed', exitCode: 5 });
    await settled();

    expect(fake.loaded).toEqual([URL_READY, URL_READY]);
    expect(logged).toContain('editor-gone');
  });

  it('offers to reload it when it stops answering, and reloads on a yes', async () => {
    await opened(async () => true);

    fake.listeners.get('unresponsive')?.();
    await settled();

    expect(fake.crashed).toBe(1);
  });

  it('takes the question away when it answers again', async () => {
    const asked: AbortSignal[] = [];
    await opened((signal) => (asked.push(signal), new Promise(() => undefined)));

    fake.listeners.get('unresponsive')?.();
    fake.listeners.get('responsive')?.();

    expect(asked[0]?.aborted).toBe(true);
    expect(fake.crashed).toBe(0);
  });
});
