import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ServerState, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { StartCause, type Refused } from './dev-server';
import { memoryOnboardingStore } from './onboarding';
import { memorySupportStore } from './support';
import type { Platform } from './platform';

const dev = vi.hoisted(() => ({ refused: null as Refused | null }));

vi.mock('./dev-server', async (original) => ({
  ...(await original<typeof import('./dev-server')>()),
  startDev: async () => dev.refused
}));

const { inspectSession } = await import('./session');

async function opened(refused: Refused) {
  dev.refused = refused;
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
  const session = inspectSession(platform, mkdtempSync(join(tmpdir(), 'feega-refused-')));
  await session.start();
  views.length = 0;
  await handle({ kind: ToHost.Ready });

  return views.filter((m): m is Extract<ViewMessage, { kind: ToView.Server }> => m.kind === ToView.Server);
}

describe('an editor that opens after the dev server was refused', () => {
  it('is told why, instead of waiting for a dev server', async () => {
    const shown = await opened({ refused: 'x has no dev script', cause: StartCause.NoScript, scripts: ['build', 'test'] });

    expect(shown.at(-1)).toMatchObject({ state: ServerState.Stopped, reason: expect.stringContaining('No dev script in package.json (scripts: build, test)') });
  });

  it('is told an API is not a web page', async () => {
    const message = 'This looks like an API (express). Feega edits web UIs. Run it in your frontend folder.';

    const shown = await opened({ refused: message, cause: StartCause.NotWeb });

    expect(shown.at(-1)).toMatchObject({ state: ServerState.Stopped, reason: expect.stringContaining(message) });
  });
});
