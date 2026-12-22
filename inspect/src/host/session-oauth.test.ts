import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToView, type ViewMessage } from '../messages';
import { oauthReady } from './oauth-return';
import { memoryAccountStore } from './account';
import type { Platform } from './platform';
import { inspectSession } from './session';

describe('a sign-in finished in the browser', () => {
  it('reloads the preview, so it leaves the waiting page', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'feega-oauth-'));
    writeFileSync(join(dir, 'package.json'), '{}');
    const sent: ViewMessage[] = [];
    const platform = { account: memoryAccountStore(), version: '1', launcher: '', send: (message: ViewMessage) => void sent.push(message), receive: () => undefined, settings: () => ({}), stored: () => undefined, store: async () => undefined, log: () => undefined } as unknown as Platform;
    const session = inspectSession(platform, dir);
    await new Promise((resolve) => setTimeout(resolve, 50));

    oauthReady();

    expect(sent).toContainEqual({ kind: ToView.Reload });
    await session.stop();
  });
});
