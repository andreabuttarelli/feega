import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp, Side } from '@feega/live-edit/live-fields';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

const PAGE = '<section class="px-4 py-8"></section>\n';
const AT = 'src/Page.svelte:1:1';
const PADDING = { at: AT, prop: LiveProp.Padding, side: Side.Y, value: '16px', rem: 16 };
const COLOR = { at: AT, prop: LiveProp.Color, value: '#ff0000' };

function setup() {
  const sent: ViewMessage[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const dir = mkdtempSync(join(tmpdir(), 'feega-revert-later-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(dir, 'src/Page.svelte'), PAGE);
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore()
  } as unknown as Platform;
  inspectSession(platform, dir);
  const history = () => (sent.filter((m) => m.kind === ToView.History).at(-1) as Extract<ViewMessage, { kind: ToView.History }>).changes;
  return { sent, send: (m: HostMessage) => handle(m), history, page: () => readFileSync(join(dir, 'src/Page.svelte'), 'utf8') };
}

const needs = (sent: ViewMessage[]) => sent.filter((m) => m.kind === ToView.RevertNeeds);

describe('reverting a change that later edits sit on', () => {
  it('asks instead of failing, and touches nothing', async () => {
    const { sent, send, history, page } = setup();
    await send({ kind: ToHost.Edit, ask: PADDING });
    await send({ kind: ToHost.Edit, ask: COLOR });
    const both = page();
    const first = history()[1];
    sent.length = 0;
    await send({ kind: ToHost.Revert, id: first.id });

    expect(needs(sent)).toEqual([expect.objectContaining({ id: first.id, count: 1, more: 0, shown: [expect.objectContaining({ file: 'Page.svelte' })] })]);
    expect(sent.filter((m) => m.kind === ToView.Edited)).toEqual([]);
    expect(page()).toBe(both);
  });

  it('lists five and counts the rest', async () => {
    const { sent, send, history } = setup();
    for (let i = 0; i < 8; i++) {
      await send({ kind: ToHost.Edit, ask: { ...PADDING, value: `${16 + i * 4}px`, rem: 16 } });
    }
    const oldest = history().at(-1)!.id;
    sent.length = 0;
    await send({ kind: ToHost.Revert, id: oldest });

    expect(needs(sent)).toEqual([expect.objectContaining({ count: 7, more: 2, shown: expect.any(Array) })]);
    expect((needs(sent)[0] as Extract<ViewMessage, { kind: ToView.RevertNeeds }>).shown).toHaveLength(5);
  });

  it('confirming reverts the lot as one step, and one redo restores it', async () => {
    const { sent, send, history, page } = setup();
    await send({ kind: ToHost.Edit, ask: PADDING });
    await send({ kind: ToHost.Edit, ask: COLOR });
    const both = page();
    await send({ kind: ToHost.RevertThrough, id: history()[1].id });

    expect(page()).toBe(PAGE);
    expect(history()).toEqual([]);
    expect(sent.filter((m) => m.kind === ToView.Edited).at(-1)).toEqual(expect.objectContaining({ ok: true, fromHistory: true }));

    await send({ kind: ToHost.Redo });

    expect(page()).toBe(both);
    expect(history()).toHaveLength(2);
  });

  it('the latest change reverts straight away', async () => {
    const { sent, send, history, page } = setup();
    await send({ kind: ToHost.Edit, ask: PADDING });
    await send({ kind: ToHost.Edit, ask: COLOR });
    await send({ kind: ToHost.Revert, id: history()[0].id });

    expect(needs(sent)).toEqual([]);
    expect(history()).toHaveLength(1);
    expect(page()).not.toBe(PAGE);
  });
});
