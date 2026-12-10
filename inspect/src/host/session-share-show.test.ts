import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

function setup() {
  const sent: ViewMessage[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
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
  inspectSession(platform, '/w/site');
  return { sent, send: (m: HostMessage) => handle(m) };
}

describe('the share button of the editor', () => {
  it('answers opening the popover with the current share state', async () => {
    const { sent, send } = setup();
    await send({ kind: ToHost.ShareShow });

    expect(sent.find((m) => m.kind === ToView.Share)).toMatchObject({ kind: ToView.Share, state: 'idle', available: false, name: 'site' });
  });
});
