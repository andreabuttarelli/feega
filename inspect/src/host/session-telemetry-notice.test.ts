import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryOnboardingStore } from './onboarding';
import { Stored, type Platform } from './platform';
import { inspectSession } from './session';
import { HintSurface, nodeHintFs } from './skill-hint';
import { EDITOR_NOTICE } from './telemetry-notice';

const noticesIn = (sent: ViewMessage[]) => sent.filter((m) => m.kind === ToView.TelemetryNotice);

function setup(surface: HintSurface = HintSurface.Panel) {
  const root = mkdtempSync(join(tmpdir(), 'feega-notice-'));
  writeFileSync(join(root, 'AGENTS.md'), '');
  mkdirSync(join(root, 'home'));
  const sent: ViewMessage[] = [];
  const stored = new Map<string, unknown>();
  let handle: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: (key: string) => stored.get(key),
    store: async (key: string, value: unknown) => void stored.set(key, value),
    log: () => undefined,
    notify: () => undefined,
    warn: async () => false,
    account: { read: async () => null },
    onboarding: memoryOnboardingStore(),
    skillHint: { fs: nodeHintFs, home: join(root, 'home'), surface, }
  } as unknown as Platform;
  inspectSession(platform, root);
  const send = async (m: HostMessage) => {
    await handle(m);
    await new Promise((r) => setTimeout(r, 20));
  };
  return { sent, stored, send };
}

const REAL_RUN = { VITEST: '', NODE_ENV: 'production', CI: '', GITHUB_ACTIONS: '', FEEGA_TELEMETRY: '', DO_NOT_TRACK: '' };

describe('telemetry notice in the session', () => {
  beforeEach(() => Object.entries(REAL_RUN).forEach(([name, value]) => vi.stubEnv(name, value)));
  afterEach(() => vi.unstubAllEnvs());

  it('shows once on the first ready and not on the next', async () => {
    const t = setup();
    await t.send({ kind: ToHost.Ready });
    await t.send({ kind: ToHost.Ready });

    expect(noticesIn(t.sent)).toEqual([{ kind: ToView.TelemetryNotice, text: EDITOR_NOTICE }]);
    expect(t.stored.get(Stored.TelemetryNoticeEditor)).toBe(true);
  });

  it('stays quiet with FEEGA_TELEMETRY=0', async () => {
    vi.stubEnv('FEEGA_TELEMETRY', '0');
    const t = setup();
    await t.send({ kind: ToHost.Ready });

    expect(noticesIn(t.sent)).toEqual([]);
  });
});
