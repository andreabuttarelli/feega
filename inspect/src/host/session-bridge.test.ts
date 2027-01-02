import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AgentAsk, ToHost, ToView, type HostMessage, type Source, type ViewMessage } from '../messages';
import { SettingKey } from '../settings';
import type { BridgeState } from './local-bridge/server';
import { memoryAccountStore } from './account';
import type { Platform } from './platform';
import { inspectSession } from './session';

const at: Source = { file: 'src/home.ts', line: 3, col: 1 };

async function setup() {
  let handle: (m: HostMessage) => unknown = () => undefined;
  const published: { projectRoot: string; state: BridgeState }[] = [];
  const log: string[] = [];
  const sent: ViewMessage[] = [];
  const platform = { account: memoryAccountStore(),
    send: (message: ViewMessage) => void sent.push(message),
    stored: () => undefined,
    store: async () => undefined,
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({ [SettingKey.SyncSelection]: false }),
    localBridge: async (projectRoot: string, state: BridgeState) => (published.push({ projectRoot, state }), { touch: () => void log.push('touch'), stop: async () => void log.push('stop') })
  } as unknown as Platform;
  const root = mkdtempSync(join(tmpdir(), 'feega-bridge-'));
  const session = inspectSession(platform, root);
  await new Promise((resolve) => setImmediate(resolve));
  return { root, log, sent, session, state: () => published[0].state, published, send: handle };
}

describe('local bridge of the session', () => {
  it('publishes the workspace it edits', async () => {
    const { published, root } = await setup();

    expect(published.map((p) => p.projectRoot)).toEqual([root]);
  });

  it('lets the chats of a saved group reach it inside the desktop app', async () => {
    process.env.FEEGA_DESKTOP_SETTINGS = join(mkdtempSync(join(tmpdir(), 'feega-desk-')), 'settings.json');
    const { state } = await setup().finally(() => delete process.env.FEEGA_DESKTOP_SETTINGS);

    expect(state().group).toBeDefined();
    await expect(state().team!.group!('nobody')).resolves.toEqual([]);
  });

  it('serves the context the panel sent', async () => {
    const { state, send } = await setup();
    expect(state().selection()).toBeNull();
    send({ kind: ToHost.Context, text: 'Feega selection' });

    expect(state().selection()).toBe('Feega selection');
  });

  it('marks the editor active on a selection', async () => {
    const { log, send } = await setup();
    send({ kind: ToHost.Selected, at });
    await new Promise((resolve) => setImmediate(resolve));

    expect(log).toEqual(['touch']);
  });

  it('serves no changes before any edit', async () => {
    const { state } = await setup();

    expect(state().changes()).toEqual([]);
  });

  it('asks the panel for a screenshot and serves what it answers', async () => {
    const { state, sent, send } = await setup();

    const shot = state().screenshot(true);
    const ask = sent.find((m) => m.kind === ToView.AgentAsk);
    expect(ask).toMatchObject({ ask: AgentAsk.Screenshot, selection: true });
    send({ kind: ToHost.AgentAnswer, id: (ask as { id: number }).id, png: 'AAA', text: null });

    expect(await shot).toBe('AAA');
  });

  it('asks the panel for the context block of the composer', async () => {
    const { state, sent, send } = await setup();

    const text = state().context();
    const ask = sent.find((m) => m.kind === ToView.AgentAsk);
    expect(ask).toMatchObject({ ask: AgentAsk.Context });
    send({ kind: ToHost.AgentAnswer, id: (ask as { id: number }).id, png: null, text: 'Feega page\npage: /' });

    expect(await text).toBe('Feega page\npage: /');
  });

  it('unregisters when the session stops', async () => {
    const { log, session } = await setup();
    await session.stop();

    expect(log).toContain('stop');
  });
});
