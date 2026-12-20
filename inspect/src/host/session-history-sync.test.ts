import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp, Side } from '@feega/live-edit/live-fields';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import { Stored, type Platform } from './platform';
import { inspectSession } from './session';

const AT = 'src/Page.svelte:1:1';
const PADDING = { at: AT, prop: LiveProp.Padding, side: Side.Y, value: '16px', rem: 16 };
const SLOW_STORE_MS = 40;

function setup() {
  const sent: ViewMessage[] = [];
  const writes = { running: 0, peak: 0, done: 0 };
  let handle: (m: HostMessage) => unknown = () => undefined;
  const dir = mkdtempSync(join(tmpdir(), 'feega-session-history-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(dir, 'src/Page.svelte'), '<section class="px-4 py-8"></section>\n');
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store: async (key: Stored) => {
      if (key !== Stored.History) {
        return;
      }
      writes.peak = Math.max(writes.peak, ++writes.running);
      await new Promise((resolve) => setTimeout(resolve, SLOW_STORE_MS));
      writes.running--;
      writes.done++;
    },
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore()
  } as unknown as Platform;
  inspectSession(platform, dir);

  return { sent, writes, handle: async (m: HostMessage) => handle(m) };
}

const histories = (sent: ViewMessage[]) => sent.filter((m) => m.kind === ToView.History);

describe('the edit history after an edit', () => {
  it('is saved and posted by the time the edit is answered', async () => {
    const { sent, writes, handle } = setup();
    await handle({ kind: ToHost.Edit, ask: PADDING });
    const posted = histories(sent).length;

    expect(posted).toBeGreaterThan(0);
    expect(writes.done).toBeGreaterThan(0);
    expect(writes.running).toBe(0);
  });

  it('is written one snapshot at a time', async () => {
    const { writes, handle } = setup();
    await Promise.all([handle({ kind: ToHost.Edit, ask: PADDING }), handle({ kind: ToHost.Edit, ask: { ...PADDING, value: '20px', rem: 20 } })]);

    expect(writes.peak).toBe(1);
  });
});
