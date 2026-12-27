import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToHost, type HostMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

describe('a ready that was waiting for the folder', () => {
  it('is answered while the session is still being built', () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-ready-'));
    writeFileSync(join(root, 'package.json'), '{}');
    const platform = {
      version: '1',
      launcher: '',
      send: () => undefined,
      receive: (heard: (message: HostMessage) => unknown) => void heard({ kind: ToHost.Ready } as HostMessage),
      settings: () => ({}),
      stored: () => undefined,
      store: async () => undefined,
      log: () => undefined,
      account: memoryAccountStore(),
      onboarding: memoryOnboardingStore(),
      watchFiles: () => ({ dispose: () => undefined })
    } as unknown as Platform;

    expect(() => inspectSession(platform, root)).not.toThrow();
  });
});
