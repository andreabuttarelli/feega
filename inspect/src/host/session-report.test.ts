import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ToHost, type HostMessage } from '../messages';
import { SettingKey } from '../settings';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

function setup(settings: Record<string, boolean> = {}) {
  const root = mkdtempSync(join(tmpdir(), 'feega-report-'));
  const report = { badge: vi.fn(), nudge: vi.fn(async (_text: string) => undefined) };
  const kept = new Map<string, unknown>();
  let deliver: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: () => undefined,
    receive: (cb: (m: HostMessage) => unknown) => (deliver = cb),
    settings: () => ({ [SettingKey.Notifications]: true, [SettingKey.NotifyReport]: true, ...settings }),
    stored: (key: string) => kept.get(key),
    store: async (key: string, value: unknown) => void kept.set(key, value),
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    watchFiles: () => ({ dispose: () => undefined }),
    report
  } as unknown as Platform;
  inspectSession(platform, root);

  return { report, send: (summary = { total: 3, page: '/pricing', reason: 'Broken link' }) => deliver({ kind: ToHost.ReportSummary, summary }) };
}

describe('project report reaches the editor', () => {
  it('badges the count and nudges once a day', async () => {
    const { report, send } = setup();

    await send();
    await send({ total: 4, page: '/pricing', reason: 'Broken link' });

    expect(report.badge).toHaveBeenLastCalledWith(4);
    expect(report.nudge).toHaveBeenCalledTimes(1);
    expect(report.nudge).toHaveBeenCalledWith('Feega found 3 things to improve on /pricing: Broken link');
  });

  it('stays quiet when the setting is off', async () => {
    const { report, send } = setup({ [SettingKey.NotifyReport]: false });

    await send();

    expect(report.badge).toHaveBeenCalledWith(3);
    expect(report.nudge).not.toHaveBeenCalled();
  });
});
