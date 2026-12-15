import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Hold, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { heldOf } from './content/field-locks';
import { memoryAccountStore } from './account';
import type { Platform } from './platform';
import { inspectSession } from './session';

describe('a developer locking a field', () => {
  it('saves it in the project and tells every view which fields are held', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'feega-holds-'));
    writeFileSync(join(dir, 'package.json'), '{}');
    const sent: ViewMessage[] = [];
    let hear: (message: HostMessage) => void = () => undefined;
    const platform = { account: memoryAccountStore(), version: '1', launcher: '', send: (message: ViewMessage) => void sent.push(message), receive: (handler: (message: HostMessage) => void) => void (hear = handler), settings: () => ({}), stored: () => undefined, store: async () => undefined, log: () => undefined } as unknown as Platform;
    const session = inspectSession(platform, dir);
    await new Promise((resolve) => setTimeout(resolve, 50));

    hear({ kind: ToHost.FieldHold, at: 'index.html:3:1', hold: Hold.Held });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(heldOf(dir)).toEqual(['index.html:3:1']);
    expect(sent.filter((m) => m.kind === ToView.FieldHolds).at(-1)).toEqual({ kind: ToView.FieldHolds, held: ['index.html:3:1'] });
    await session.stop();
  });
});
