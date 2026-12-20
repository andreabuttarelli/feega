import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

function setup() {
  const sent: ViewMessage[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const dir = mkdtempSync(join(tmpdir(), 'feega-session-list-'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { react: '1' } }));
  mkdirSync(join(dir, 'public'), { recursive: true });
  writeFileSync(join(dir, 'public/logo.svg'), '<svg/>');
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

  return { sent, send: (m: HostMessage) => handle(m) };
}

describe('the images of the project', () => {
  it('are listed as site urls for the image picker', async () => {
    const { sent, send } = setup();

    await send({ kind: ToHost.ImagesList });

    expect(sent.find((m) => m.kind === ToView.ProjectImages)).toMatchObject({ kind: ToView.ProjectImages, urls: ['/logo.svg'], previews: { '/logo.svg': expect.stringMatching(/^data:image\/svg\+xml;base64,/) } });
  });
});
