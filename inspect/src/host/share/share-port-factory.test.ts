import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocketServer } from 'ws';
import { cloudShare } from './share-port-factory';
import type { ShareApi } from './share-host';
import type { CommentsCloud } from '../comments';

let closers: (() => void)[] = [];
afterEach(() => closers.splice(0).forEach((close) => close()));

async function relay() {
  const server = createServer();
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (request, socket, head) => wss.handleUpgrade(request, socket, head, () => undefined));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  closers.push(() => (wss.close(), server.closeAllConnections(), server.close()));

  return `ws://127.0.0.1:${(server.address() as AddressInfo).port}/host`;
}

describe('cloudShare handover', () => {
  it('starts the share once and hands it to the next controller without opening a second one', async () => {
    const relayUrl = await relay();
    const startSession = vi.fn(async () => ({ id: 'sess-1', url: 'https://abcdefghij.sessions.test', hostToken: 'host-jwt', expiresAt: '2026-12-30T00:00:00Z' }));
    const closeSession = vi.fn(async () => ({ snapshotUploadUrl: '' }));
    const api = {
      startSession,
      closeSession,
      setMember: async () => ({}),
      removeMember: async () => ({}),
      heartbeat: async () => ({ ok: true }),
      profileName: async () => 'Feega Cloud'
    } as unknown as ShareApi & CommentsCloud['api'];

    const ports = cloudShare({ api, relayUrl, send: fetch, editorUrl: async () => 'http://127.0.0.1:1/' });
    const first = ports.share.control({ onPresence: () => undefined, onAgents: () => undefined, onEnded: () => undefined });
    const info1 = await first.start({ dir: '/vercel/app', projectName: 'app', editorUrl: 'http://127.0.0.1:1/' });

    const onEnded = vi.fn();
    const second = ports.share.control({ onPresence: () => undefined, onAgents: () => undefined, onEnded });
    const info2 = await second.start({ dir: '/vercel/app', projectName: 'app', editorUrl: 'http://127.0.0.1:1/' });

    expect(startSession).toHaveBeenCalledTimes(1);
    expect(info2).toEqual(info1);

    await second.stop(info2.id);
    expect(closeSession).toHaveBeenCalledTimes(1);
  });
});
