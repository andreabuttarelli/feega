import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { SettingKey } from '../settings';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

const CARD = '<div class="bg-[#ff0000]">a</div>\n';

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'feega-design-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(root, 'src/Card.svelte'), CARD);
  const sent: ViewMessage[] = [];
  let deliver: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => void sent.push(m),
    receive: (cb: (m: HostMessage) => unknown) => (deliver = cb),
    settings: () => ({ [SettingKey.PreviewUnknown]: false }),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    watchFiles: () => ({ dispose: () => undefined })
  } as unknown as Platform;
  inspectSession(platform, root);
  return { root, sent, send: (m: HostMessage) => deliver(m) };
}

const designs = (sent: ViewMessage[]) => sent.filter((m) => m.kind === ToView.Design) as Extract<ViewMessage, { kind: ToView.Design }>[];

describe('design system through the session', () => {
  it('answers a read with the items found in the project', async () => {
    const { sent, send } = setup();

    await send({ kind: ToHost.DesignRead });

    expect(designs(sent)[0].items.map((i) => [i.id, i.count])).toEqual([['colour:#ff0000', 1]]);
  });

  it('applies an edit to the source, reports it, and sends the new items', async () => {
    const { root, sent, send } = setup();

    await send({ kind: ToHost.DesignApply, id: 'colour:#ff0000', value: '#00ff00' });

    expect(readFileSync(join(root, 'src/Card.svelte'), 'utf8')).toBe('<div class="bg-[#00ff00]">a</div>\n');
    expect(sent.some((m) => m.kind === ToView.Edited && m.ok)).toBe(true);
    expect(designs(sent).at(-1)!.items.map((i) => i.id)).toEqual(['colour:#00ff00']);
  });

  it('reports a refusal instead of writing', async () => {
    const { root, sent, send } = setup();

    await send({ kind: ToHost.DesignApply, id: 'colour:#123456', value: '#00ff00' });

    expect(readFileSync(join(root, 'src/Card.svelte'), 'utf8')).toBe(CARD);
    expect(sent.some((m) => m.kind === ToView.Edited && !m.ok)).toBe(true);
  });
});
