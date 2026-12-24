import { quiet } from './quiet';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

const COLOR = { at: 'src/Page.svelte:1:1', prop: LiveProp.Color, value: '#ff0000' };

function setup(store: Platform['store']) {
  const sent: ViewMessage[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const dir = mkdtempSync(join(tmpdir(), 'feega-history-posts-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(dir, 'src/Page.svelte'), '<section class="px-4"></section>\n');
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store,
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore()
  } as unknown as Platform;
  inspectSession(platform, dir);

  return { sent, send: async (m: HostMessage) => ((await handle(m)), await quiet(sent)) };
}

const lastHistory = (sent: ViewMessage[]) => sent.filter((m) => m.kind === ToView.History).at(-1) as Extract<ViewMessage, { kind: ToView.History }> | undefined;

describe('the undo and redo buttons after an applied edit', () => {
  it('can undo once the edit is written', async () => {
    const { sent, send } = setup(async () => undefined);
    await send({ kind: ToHost.Edit, ask: COLOR });

    expect(lastHistory(sent)?.canUndo).toBe(true);
  });

  it('still hear about the edit when the place that keeps the history fails', async () => {
    const { sent, send } = setup(async () => {
      throw new Error('the store is not reachable');
    });
    await send({ kind: ToHost.Edit, ask: COLOR });

    expect(lastHistory(sent)?.canUndo).toBe(true);
  });
});
