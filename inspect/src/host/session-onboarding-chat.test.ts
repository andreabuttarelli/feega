import { mkdtempSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Onboarding, OnboardingMode, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { SettingKey } from '../settings';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import { memorySupportStore } from './support';
import type { Platform } from './platform';

const dev = vi.hoisted(() => ({ upstream: '' }));

vi.mock('./dev-server', async (original) => ({
  ...(await original<typeof import('./dev-server')>()),
  startDev: async () => ({
    url: dev.upstream,
    upstream: dev.upstream,
    plan: { framework: 'sveltekit', appDir: '' },
    launch: 'vite',
    attached: false,
    pid: null,
    command: 'vite',
    stop: () => undefined,
    exited: () => undefined
  })
}));

const { inspectSession } = await import('./session');

const open: Server[] = [];

afterEach(() => open.splice(0).forEach((s) => s.close()));

async function opened(settings: Record<string, unknown>) {
  const server = createServer();
  open.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  dev.upstream = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const sent: ViewMessage[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const stored = new Map<string, unknown>();
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => settings,
    stored: (key: string) => stored.get(key),
    store: async (key: string, value: unknown) => void stored.set(key, value),
    log: () => undefined,
    notify: () => undefined,
    warn: async () => false,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    support: memorySupportStore()
  } as unknown as Platform;
  const session = inspectSession(platform, mkdtempSync(join(tmpdir(), 'feega-onb-chat-')));
  const until = async (check: () => boolean) => {
    for (let i = 0; i < 200 && !check(); i++) {
      await new Promise((r) => setTimeout(r, 5));
    }
  };
  return { session, sent, send: (m: HostMessage) => handle(m), until };
}

const shown = (sent: ViewMessage[]) => sent.filter((m): m is Extract<ViewMessage, { kind: ToView.Onboarding }> => m.kind === ToView.Onboarding);

const CHAT = { [SettingKey.ChatOnboarding]: true };

describe('the chat onboarding starts when a project opens', () => {
  it('stays quiet while no project is open', async () => {
    const t = await opened(CHAT);
    t.send({ kind: ToHost.Ready });
    await t.until(() => false);

    expect(shown(t.sent)).toEqual([]);
    t.session.stop();
  });

  it('appears the first time a project opens', async () => {
    const t = await opened(CHAT);
    t.send({ kind: ToHost.Ready });
    await t.session.start();
    await t.until(() => shown(t.sent).length > 0);

    expect(shown(t.sent)).toEqual([{ kind: ToView.Onboarding, state: Onboarding.Pending, mode: OnboardingMode.Chat }]);
    t.session.stop();
  });

  it('reaches a view that loads after the project opened', async () => {
    const t = await opened(CHAT);
    await t.session.start();
    const before = shown(t.sent).length;
    t.send({ kind: ToHost.Ready });
    await t.until(() => shown(t.sent).length > before);

    expect(shown(t.sent).at(-1)).toEqual({ kind: ToView.Onboarding, state: Onboarding.Pending, mode: OnboardingMode.Chat });
    t.session.stop();
  });

  it('the dialog still shows on ready with no project', async () => {
    const t = await opened({});
    t.send({ kind: ToHost.Ready });
    await t.until(() => shown(t.sent).length > 0);

    expect(shown(t.sent)).toEqual([{ kind: ToView.Onboarding, state: Onboarding.Pending, mode: OnboardingMode.Dialog }]);
    t.session.stop();
  });
});
