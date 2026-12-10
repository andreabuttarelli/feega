import { mkdtempSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import { memorySupportStore } from './support';
import type { Platform } from './platform';

const dev = vi.hoisted(() => ({ upstream: '', appDir: '' }));

vi.mock('./dev-server', async (original) => ({
  ...(await original<typeof import('./dev-server')>()),
  startDev: async () => ({
    url: dev.upstream,
    upstream: dev.upstream,
    plan: { framework: 'sveltekit', appDir: dev.appDir },
    launch: 'vite',
    attached: false,
    pid: null,
    command: 'vite',
    stop: () => undefined,
    exited: () => undefined
  })
}));

const { inspectSession } = await import('./session');

const open: Server[] = [];

afterEach(() => open.splice(0).forEach((s) => s.close()));

async function started(appDir: string) {
  const server = createServer();
  open.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  dev.upstream = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  dev.appDir = appDir;
  const stored = new Map<string, unknown>();
  const platform = {
    version: '1',
    launcher: '',
    send: () => undefined,
    receive: () => undefined,
    settings: () => ({}),
    stored: (key: string) => stored.get(key),
    store: async (key: string, value: unknown) => void stored.set(key, value),
    log: () => undefined,
    notify: () => undefined,
    warn: async () => false,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    support: memorySupportStore()
  } as unknown as Platform;
  const workspace = mkdtempSync(join(tmpdir(), 'feega-monorepo-'));
  const session = inspectSession(platform, workspace);
  await session.start();
  const root = session.root();
  session.stop();

  return { workspace, root };
}

describe('a session opened at a monorepo root', () => {
  it('resolves source paths against the app that owns the dev server', async () => {
    const t = await started('apps/web');

    expect(t.root).toBe(join(t.workspace, 'apps/web'));
  });

  it('keeps the root when the root is the app', async () => {
    const t = await started('');

    expect(t.root).toBe(t.workspace);
  });
});
