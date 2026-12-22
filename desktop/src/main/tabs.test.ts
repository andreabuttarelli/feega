import { mkdtempSync } from 'node:fs';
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
  session: { defaultSession: { webRequest: { onBeforeRequest: () => undefined }, on: () => undefined, setPermissionRequestHandler: () => undefined, setPermissionCheckHandler: () => undefined } },
  WebFrameMain: undefined,
  get webFrameMain() {
    return electron.frames;
  },
  WebContentsView: class {
    webContents = {
      id: 1,
      ipc: { on: () => undefined },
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
    closed: () => undefined
  });
  await host.open(mkdtempSync(join(tmpdir(), 'feega-frame-')));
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
