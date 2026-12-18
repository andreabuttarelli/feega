import { mkdtempSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServerAction, ServerState, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { LogStream } from './dev-log';
import { memoryOnboardingStore } from './onboarding';
import { memorySupportStore } from './support';
import type { StartHooks } from './dev-server';
import type { Exit } from './server-stop';
import type { Platform } from './platform';

const MAX_RESPAWNS = 3;
const WAIT_MS = 5000;

const dev = vi.hoisted(() => ({ calls: [] as { hooks: StartHooks; port: number | null }[], exits: [] as ((exit: Exit) => void)[], upstream: '' }));

vi.mock('./dev-server', async (original) => ({
  ...(await original<typeof import('./dev-server')>()),
  startDev: async (_root: string, _launcher: string, hooks: StartHooks, _command: string, _attach: unknown, _app: unknown, port: number | null) => {
    dev.calls.push({ hooks, port });

    return {
      url: dev.upstream,
      upstream: dev.upstream,
      plan: { framework: 'vite', appDir: '' },
      launch: 'vite',
      attached: false,
      pid: null,
      command: 'vite',
      stop: () => undefined,
      exited: (then: (exit: Exit) => void) => dev.exits.push(then)
    };
  }
}));

const { inspectSession } = await import('./session');

const open: Server[] = [];

async function liveServer(): Promise<number> {
  const server = createServer();
  open.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));

  return (server.address() as { port: number }).port;
}

async function setup() {
  const port = await liveServer();
  dev.upstream = `http://127.0.0.1:${port}/`;
  dev.calls.length = 0;
  dev.exits.length = 0;
  const views: ViewMessage[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => views.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    notify: () => undefined,
    warn: async () => false,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    support: memorySupportStore()
  } as unknown as Platform;
  const session = inspectSession(platform, mkdtempSync(join(tmpdir(), 'feega-stop-')));
  await session.start();
  const stops = () => views.filter((m): m is Extract<ViewMessage, { kind: ToView.DevStopped }> => m.kind === ToView.DevStopped);
  const die = (exit: Exit) => dev.exits.at(-1)!(exit);

  return { port, session, views, stops, die, send: async (m: HostMessage) => void (await handle(m)) };
}

const SETTLE_MS = 100;

const finish = async (session: { stop: () => void }) => (await new Promise((r) => setTimeout(r, SETTLE_MS)), session.stop());

afterEach(() => open.splice(0).forEach((s) => s.close()));

describe('a dev server Feega started that dies', () => {
  it('tells the user why, with its last output, and starts it again on the same port', async () => {
    const t = await setup();
    dev.calls[0].hooks.log('Error: Cannot find module "x"\n', LogStream.Err);

    t.die({ code: 1, signal: null });

    await vi.waitFor(() => expect(dev.calls).toHaveLength(2), { timeout: WAIT_MS });
    expect(t.stops().find((m) => m.stop)?.stop).toMatchObject({ detail: 'The dev server exited with code 1. Feega is restarting it.', output: expect.stringContaining('Cannot find module "x"'), action: null });
    expect(dev.calls[1].port).toBe(t.port);
    await finish(t.session);
  });

  it('stops restarting after the cap and offers a Restart that starts it again', async () => {
    const t = await setup();

    for (let i = 1; i <= MAX_RESPAWNS; i++) {
      t.die({ code: 1, signal: null });
      await vi.waitFor(() => expect(dev.calls).toHaveLength(i + 1), { timeout: WAIT_MS });
    }
    t.die({ code: null, signal: 'SIGKILL' });

    await vi.waitFor(() => expect(t.stops().at(-1)?.stop?.action).toEqual({ kind: ServerAction.Start, label: 'Restart' }), { timeout: WAIT_MS });
    expect(t.stops().at(-1)?.stop?.detail).toContain('killed by SIGKILL');
    expect(t.views).toContainEqual(expect.objectContaining({ kind: ToView.Server, state: ServerState.Stopped }));
    expect(dev.calls).toHaveLength(MAX_RESPAWNS + 1);

    await t.send({ kind: ToHost.Server, action: ServerAction.Start });

    expect(dev.calls).toHaveLength(MAX_RESPAWNS + 2);
    await finish(t.session);
  });

  it('replays the notice to a view that loads after the death', async () => {
    const t = await setup();
    for (let i = 1; i <= MAX_RESPAWNS; i++) {
      t.die({ code: 1, signal: null });
      await vi.waitFor(() => expect(dev.calls).toHaveLength(i + 1), { timeout: WAIT_MS });
    }
    t.die({ code: 1, signal: null });
    await vi.waitFor(() => expect(t.stops().at(-1)?.stop?.action).not.toBeNull(), { timeout: WAIT_MS });
    const before = t.stops().length;

    await t.send({ kind: ToHost.Ready });

    expect(t.stops().length).toBeGreaterThan(before);
    await finish(t.session);
  });
});
