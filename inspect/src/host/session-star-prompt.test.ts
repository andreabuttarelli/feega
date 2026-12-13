import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

afterEach(() => vi.unstubAllEnvs());

async function starMessages() {
  const sent: ViewMessage[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => void sent.push(m),
    receive: (fn: (m: HostMessage) => unknown) => void (handle = fn),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore()
  } as unknown as Platform;
  const session = inspectSession(platform, mkdtempSync(join(tmpdir(), 'feega-star-')));
  await handle({ kind: ToHost.Ready });
  await new Promise((r) => setTimeout(r, 20));
  await session.stop();

  return sent.filter((m) => m.kind === ToView.StarPrompt);
}

describe('star prompt in the session', () => {
  it('is allowed in an ordinary environment', async () => {
    vi.stubEnv('FEEGA_TELEMETRY', '');
    vi.stubEnv('DO_NOT_TRACK', '');
    vi.stubEnv('FEEGA_INTERNAL', '');
    vi.stubEnv('CI', undefined as unknown as string);

    expect(await starMessages()).toEqual([{ kind: ToView.StarPrompt, allowed: true }]);
  });

  it('is silent with telemetry off', async () => {
    vi.stubEnv('FEEGA_TELEMETRY', '0');

    expect(await starMessages()).toEqual([{ kind: ToView.StarPrompt, allowed: false }]);
  });
});
