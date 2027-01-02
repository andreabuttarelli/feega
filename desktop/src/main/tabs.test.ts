
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

type FrameLookup = { fromId: (processId: number, routingId: number) => unknown };

const electron = vi.hoisted(() => ({
  listeners: new Map<string, (...args: unknown[]) => void>(),
  frames: undefined as FrameLookup | undefined
}));

vi.mock('electron', () => ({
  app: { isPackaged: false, getPath: () => '' },
  powerSaveBlocker: {},
  session: { defaultSession: { webRequest: { onBeforeRequest: () => undefined }, on: () => undefined, setPermissionRequestHandler: () => undefined, setPermissionCheckHandler: () => undefined } },
  WebFrameMain: undefined,
  get webFrameMain() {
    return electron.frames;
  },
  WebContentsView: class {
    webContents = {
      id: 1,
      ipc: { on() {} },
      focus() {},
      on: (event: string, listener: (...args: unknown[]) => void) => {
        electron.listeners.set(event, listener);
      },
      close() {},
      setWindowOpenHandler() {},
      loadURL() {
        return Promise.resolve();
      },
      send() {},
      executeJavaScript() {
        return Promise.resolve();
      }
    };

    setBackgroundColor() {}

    setVisible() {}

    setBounds() {}
  }
}));

const REFUSED = -102;
const PROCESS_ID = 4;
const ROUTING_ID = 8;
const FAILED_URL = 'http://127.0.0.1:9/login';

async function subframeFail(frames: FrameLookup | undefined) {
  vi.resetModules();
  electron.listeners.clear();
  electron.frames = frames;
  const { tabHost } = await import('./tabs');
  const window = {
    on: () => undefined,
    getContentSize: () => [800, 600],
    contentView: { addChildView: () => undefined, removeChildView: () => undefined },
    isDestroyed: () => false
  };
  const host = tabHost(window as never, () => undefined, {} as never, {
    options: () => ({}) as never,
    opened: () => undefined,
    closed: () => undefined,
    recents: () => [],
    busy: () => false
  });
  await host.open(join(tmpdir(), 'feega-frame-gone'));
  const fail = electron.listeners.get('did-fail-load');
  if (!fail) {
    throw new Error('did-fail-load was not registered');
  }

  return fail;
}

function failSubframe(fail: (...args: unknown[]) => void) {
  fail({}, REFUSED, 'ERR_CONNECTION_REFUSED', FAILED_URL, false, PROCESS_ID, ROUTING_ID);
}

describe('did-fail-load', () => {
  it('asks webFrameMain for the subframe that failed', async () => {
    const fromId = vi.fn(() => undefined);
    const fail = await subframeFail({ fromId });

    failSubframe(fail);

    expect(fromId).toHaveBeenCalledWith(PROCESS_ID, ROUTING_ID);
  });

  it('stays up when webFrameMain is missing', async () => {
    const fail = await subframeFail(undefined);

    expect(() => failSubframe(fail)).not.toThrow();
  });
});

describe('place windows', () => {
  it('includes the prewarmed home window', async () => {
    vi.resetModules();
    electron.listeners.clear();
    const { tabHost } = await import('./tabs');
    const window = {
      on: () => undefined,
      getContentSize: () => [800, 600],
      contentView: { addChildView: () => undefined, removeChildView: () => undefined },
      isDestroyed: () => false
    };
    const host = tabHost(window as never, () => undefined, {} as never, {
      options: () => ({}) as never,
      opened: () => undefined,
      closed: () => undefined,
      recents: () => [],
      busy: () => false,
      home: { on: () => true, arrival: async () => ({}) as never, runtime: async () => undefined, settled: async () => undefined }
    } as never);
    host.ready();

    expect(host.windows().filter((one) => one.dir === '')).toEqual([{ key: expect.any(String), dir: '', ready: false }]);
  });
});

describe('remembered project tabs', () => {
  it('draws saved tabs for a sleeping project and removes one closed before it wakes', async () => {
    vi.resetModules();
    electron.listeners.clear();
    const { tabHost } = await import('./tabs');
    const saved: { dir: string; tabs: string[]; active: string }[] = [];
    const window = {
      on: () => undefined,
      getContentSize: () => [800, 600],
      contentView: { addChildView: () => undefined, removeChildView: () => undefined },
      isDestroyed: () => false
    };
    const host = tabHost(window as never, () => undefined, {} as never, {
      options: () => ({}) as never,
      opened: () => undefined,
      closed: () => undefined,
      saved: (dir: string, state: { tabs: { id: string }[]; active: string }) => void saved.push({ dir, tabs: state.tabs.map((tab) => tab.id), active: state.active }),
      recents: () => [],
      busy: () => false
    } as never);
    host.doze('/work/shop', {
      tabs: [
        { id: 'home', title: 'Home', closable: true, kind: 'page' },
        { id: 'about', title: 'About', closable: true, kind: 'page' }
      ],
      active: 'home'
    });

    expect(host.list()[0].views.map((tab) => tab.id)).toEqual(['home', 'about']);
    host.removeView(host.list()[0].id, 'about');

    expect(host.list()[0].views.map((tab) => tab.id)).toEqual(['home']);
    expect(saved.at(-1)).toEqual({ dir: '/work/shop', tabs: ['home'], active: 'home' });
  });
});
