import { mkdtempSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToHost, type HostMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import { memorySupportStore } from './support';
import type { Platform } from './platform';

const dev = vi.hoisted(() => ({ upstream: '' }));

vi.mock('./dev-server', async (original) => ({
  ...(await original<typeof import('./dev-server')>()),
  startDev: async () => ({
    url: dev.upstream,
    upstream: dev.upstream,
    plan: { framework: 'astro', appDir: '' },
    launch: 'script',
    attached: false,
    pid: null,
    command: 'astro dev',
    stop: () => undefined,
    exited: () => undefined
  })
}));

const { inspectSession } = await import('./session');

const open: Server[] = [];

async function setup() {
  const server = createServer();
  open.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  dev.upstream = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const logs: string[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: () => undefined,
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: (line: string) => logs.push(line),
    notify: () => undefined,
    warn: async () => false,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    support: memorySupportStore()
  } as unknown as Platform;
  const session = inspectSession(platform, mkdtempSync(join(tmpdir(), 'feega-nosource-')));
  await session.start();

  return { session, logs, send: async (m: HostMessage) => void (await handle(m)) };
}

afterEach(() => open.splice(0).forEach((s) => s.close()));

describe('a preview with no tagged elements', () => {
  it('logs one terminal line naming the framework', async () => {
    const t = await setup();

    await t.send({ kind: ToHost.NoSource });

    const lines = t.logs.filter((line) => line.includes('Astro') && /source/i.test(line));
    expect(lines).toHaveLength(1);
    t.session.stop();
  });
});
