import { afterEach, describe, expect, it } from 'vitest';
import { openSocket } from './socket-link';

class FakeSocket {
  static last: FakeSocket;
  onopen: () => void = () => undefined;
  onerror: () => void = () => undefined;
  onclose: () => void = () => undefined;
  onmessage: (event: { data: string }) => void = () => undefined;
  constructor(readonly url: string) {
    FakeSocket.last = this;
  }
  send() {}
}

const original = globalThis.WebSocket;

afterEach(() => {
  globalThis.WebSocket = original;
});

describe('openSocket', () => {
  it('tells the listeners when the socket closes after it opened', async () => {
    globalThis.WebSocket = FakeSocket as never;
    const opening = openSocket({ url: 'ws://host/phone' });
    FakeSocket.last.onopen();
    const link = await opening;
    const seen: string[] = [];
    link.closed(() => seen.push('closed'));

    FakeSocket.last.onclose();

    expect(seen).toEqual(['closed']);
  });

  it('closes a link that is already closed for a late listener', async () => {
    globalThis.WebSocket = FakeSocket as never;
    const opening = openSocket({ url: 'ws://host/phone' });
    FakeSocket.last.onopen();
    const link = await opening;
    FakeSocket.last.onclose();
    const seen: string[] = [];
    link.closed(() => seen.push('late'));

    expect(seen).toEqual(['late']);
  });
});
