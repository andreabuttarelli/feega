import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Channel } from './types';

const electron = vi.hoisted(() => ({
  ipc: { on: vi.fn(), removeListener: vi.fn(), invoke: vi.fn(), send: vi.fn(), sendSync: vi.fn() },
  exposed: {} as Record<string, unknown>
}));

vi.mock('electron', () => ({
  contextBridge: { exposeInMainWorld: vi.fn((name: string, api: unknown) => void (electron.exposed[name] = api)) },
  ipcRenderer: electron.ipc,
  webUtils: { getPathForFile: vi.fn() }
}));

describe('the view preload place bridge', () => {
  beforeAll(async () => {
    await import('./view-preload');
  });

  it('stops hearing carried drafts when unsubscribed', () => {
    const api = electron.exposed.feegaDesktop as { place: { on: (handle: (draft: unknown) => void) => () => void } };
    const heard: unknown[] = [];
    const stop = api.place.on((draft) => heard.push(draft));
    const listener = electron.ipc.on.mock.calls.find(([channel]) => channel === Channel.PlaceCarry)?.[1] as (_event: unknown, draft: unknown) => void;
    listener({}, { text: 'one' });
    stop();

    expect(electron.ipc.removeListener).toHaveBeenCalledWith(Channel.PlaceCarry, listener);
    expect(heard).toEqual([{ text: 'one' }]);
  });
});
