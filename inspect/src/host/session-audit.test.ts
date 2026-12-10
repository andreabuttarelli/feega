import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import { memorySupportStore } from './support';
import type { Platform } from './platform';

vi.mock('./dev-server', async (original) => ({
  ...(await original<typeof import('./dev-server')>()),
  startDev: async () => ({ refused: 'stopped for the test' })
}));

const { inspectSession } = await import('./session');

async function opened(root: string) {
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
  await inspectSession(platform, root).start();

  return { views, send: async (m: HostMessage) => void (await handle(m)) };
}

describe('project files for the page checks', () => {
  it('sends only the files the checks read', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-audit-'));
    mkdirSync(join(root, 'static'));
    writeFileSync(join(root, 'DESIGN.md'), '# Design');
    writeFileSync(join(root, 'static/robots.txt'), 'User-agent: *');
    writeFileSync(join(root, 'index.ts'), '');
    const t = await opened(root);

    await t.send({ kind: ToHost.AuditPaths });

    expect(t.views).toContainEqual({ kind: ToView.AuditPaths, paths: expect.arrayContaining(['DESIGN.md', 'static/robots.txt']) });
    expect(t.views.find((m) => m.kind === ToView.AuditPaths)).not.toMatchObject({ paths: expect.arrayContaining(['index.ts']) });
  });
});
