import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { memoryAccountStore } from './account';
import type { StartHooks } from './dev-server';
import { memoryOnboardingStore } from './onboarding';
import { Stored, type Platform } from './platform';

const PID = 4242;

const dev = vi.hoisted(() => ({ exit: () => undefined as unknown }));

vi.mock('./dev-server', async (original) => ({
  ...(await original<typeof import('./dev-server')>()),
  startDevNow: async (_workspace: string, _launcher: string, hooks: StartHooks) => {
    hooks.spawned(PID);
    const url = 'http://127.0.0.1:9/';

    return { url, upstream: url, plan: { framework: 'vite', appDir: '' }, launch: 'vite', attached: false, pid: PID, command: 'vite', stop: () => undefined, exited: (heard: (exit: { code: number }) => void) => (dev.exit = () => heard({ code: 0 })) };
  }
}));

const { inspectSession } = await import('./session');

it('keeps the started server on the list the next launch cleans, until it exits', async () => {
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
    onboarding: memoryOnboardingStore()
  } as unknown as Platform;
  const root = mkdtempSync(join(tmpdir(), 'feega-orphans-'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { vite: '6' } }));
  const session = inspectSession(platform, root);

  await session.start();
  expect(stored.get(Stored.Pids)).toEqual([{ pid: PID, app: root, owner: process.pid }]);

  dev.exit();
  await vi.waitFor(() => expect(stored.get(Stored.Pids)).toEqual([]));
});
