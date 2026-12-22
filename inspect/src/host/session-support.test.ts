import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OpensIn, ToHost, type HostMessage, type ViewMessage } from '../messages';
import { SUPPORT_ITEMS, SupportItem } from '../support';
import { memoryAccountStore } from './account';
import { kindAllowed } from './content/content-role';
import type { Platform } from './platform';
import { inspectSession } from './session';

const SETTLE_MS = 80;
const STAR_URL = SUPPORT_ITEMS.find((entry) => entry.id === SupportItem.Star)?.url;

async function open() {
  const dir = mkdtempSync(join(tmpdir(), 'feega-support-'));
  writeFileSync(join(dir, 'package.json'), '{}');
  const opened: string[] = [];
  const marked: string[] = [];
  let hear: (message: HostMessage) => void = () => undefined;
  const platform = {
    account: memoryAccountStore(),
    version: '1',
    launcher: '',
    send: (_message: ViewMessage) => undefined,
    receive: (handler: (message: HostMessage) => void) => void (hear = handler),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    openExternal: async (url: string) => void opened.push(url),
    support: { mark: async (item: string) => void marked.push(item), read: async () => [] }
  } as unknown as Platform;
  const session = inspectSession(platform, dir);
  await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

  const say = async (message: HostMessage) => {
    hear(message);
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  };

  return { say, opened, marked, stop: () => session.stop() };
}

describe('a support action', () => {
  it('opens its link on the host and marks it when the host is asked', async () => {
    const session = await open();

    await session.say({ kind: ToHost.Support, item: SupportItem.Star });

    expect(session.opened).toEqual([STAR_URL]);
    expect(session.marked).toEqual([SupportItem.Star]);
    await session.stop();
  });

  it('only marks it when the webview opened the link itself', async () => {
    const session = await open();

    await session.say({ kind: ToHost.Support, item: SupportItem.Star, opensIn: OpensIn.Webview });

    expect(session.opened).toEqual([]);
    expect(session.marked).toEqual([SupportItem.Star]);
    await session.stop();
  });

  it('is never allowed to a visitor of a shared session', () => {
    expect(kindAllowed(ToHost.Support)).toBe(false);
  });
});
