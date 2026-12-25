import { describe, expect, it, vi } from 'vitest';
import { hostKeyPair } from '../../../packages/share-protocol/src/host-proof';
import { hostAccept, type Channel } from '../../../packages/share-protocol/src/seal';
import { sealedSocket } from './sealed-socket';
import type { SocketLike } from './socket-link';

const HOST = 'abcdefghij';

class Raw implements SocketLike {
  readyState = 0;
  sent: string[] = [];
  closed = 0;
  handlers: Record<string, ((event: { data?: string; code?: number }) => void)[]> = {};
  addEventListener(type: string, handler: (event: { data?: string; code?: number }) => void) {
    (this.handlers[type] ??= []).push(handler);
  }
  send(text: string) {
    this.sent.push(text);
  }
  close() {
    this.closed++;
  }
  fire(type: string, data?: string, code?: number) {
    this.handlers[type]?.forEach((handler) => handler({ data, code }));
  }
}

async function rig(pinnedOther = false) {
  const identity = await hostKeyPair();
  const raw = new Raw();
  const pinned = pinnedOther ? (await hostKeyPair()).publicKey : identity.publicKey;
  const sealed = sealedSocket(() => raw, { hostKey: pinned, hostId: HOST });
  const opened: string[] = [];
  const heard: string[] = [];
  sealed.addEventListener('open', () => void opened.push('open'));
  sealed.addEventListener('message', (event) => void heard.push(String(event.data)));
  await vi.waitFor(() => expect(raw.handlers.open).toBeDefined());
  raw.readyState = 1;
  raw.fire('open');
  const accepted = (await hostAccept(identity, HOST, JSON.parse(raw.sent[0])))!;
  const welcome = JSON.stringify({ kind: 'e2ee', ...accepted.welcome });

  return { raw, sealed, opened, heard, welcome, channel: accepted.channel as Channel };
}

describe('the sealed socket of the web editor', () => {
  it('is not open until the host has proved its key, then carries only sealed text', async () => {
    const { raw, sealed, opened, heard, welcome, channel } = await rig();
    expect(opened).toEqual([]);
    expect(sealed.readyState).toBe(0);

    raw.fire('message', welcome);
    await new Promise((resolve) => setTimeout(resolve, 20));
    sealed.send('{"kind":"edit"}');
    raw.fire('message', channel.sealText('{"kind":"saved"}'));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(opened).toEqual(['open']);
    expect(sealed.readyState).toBe(1);
    expect(channel.openText(raw.sent[1])).toBe('{"kind":"edit"}');
    expect(raw.sent[1]).not.toContain('edit');
    expect(heard).toEqual(['{"kind":"saved"}']);
  });

  it('never opens for a host that is not the pinned one, and hangs up', async () => {
    const { raw, sealed, opened, welcome } = await rig(true);

    raw.fire('message', welcome);
    await new Promise((resolve) => setTimeout(resolve, 20));
    sealed.send('secret');

    expect(opened).toEqual([]);
    expect(raw.closed).toBe(1);
    expect(raw.sent).toHaveLength(1);
  });
});
