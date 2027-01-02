import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OwnerRefused } from './owner-claim';
import { PairingLost, type PhoneAuth } from './phone-auth';
import { CHECK_MS, CONNECT_TIMEOUT_MS, HEARTBEAT_MS, SILENT_DROP_MS, openSocket } from './socket-link';

class FakeSocket {
  static all: FakeSocket[] = [];
  static get last() {
    return FakeSocket.all.at(-1)!;
  }
  onopen: () => void = () => undefined;
  onerror: () => void = () => undefined;
  onclose: () => void = () => undefined;
  onmessage: (event: { data: string }) => void = () => undefined;
  sent: any[] = [];
  closes = 0;
  constructor(readonly url: string, _protocols?: unknown, readonly options?: { headers?: Record<string, string> }) {
    FakeSocket.all.push(this);
  }
  send(text: string) {
    this.sent.push(JSON.parse(text));
  }
  close() {
    this.closes++;
  }
  hear(message: object) {
    this.onmessage({ data: JSON.stringify(message) });
  }
}

const original = globalThis.WebSocket;

beforeEach(() => {
  FakeSocket.all = [];
  globalThis.WebSocket = FakeSocket as never;
});

afterEach(() => {
  globalThis.WebSocket = original;
  vi.useRealTimers();
});

const PROVE: PhoneAuth = { kind: 'prove', deviceId: 'dev', hostId: 'host', sign: () => 'sig' };
const READY = { kind: 'phone-ready', addresses: ['10.0.0.2'], port: 47633, label: 'Ada Mac', local: 'ada-mac.local' };

describe('the visit cookie', () => {
  const target = { url: 'ws://host/phone', headers: { cookie: 'feega_visit=abc', other: 'kept' } };

  afterEach(() => vi.unstubAllGlobals());

  it('is left to the phone, which adds it by itself and would send it twice', () => {
    vi.stubGlobal('navigator', { product: 'ReactNative' });
    void openSocket(target).catch(() => undefined);

    expect(FakeSocket.last.options?.headers).toEqual({ other: 'kept' });
  });

  it('is sent by hand where nothing adds it', () => {
    vi.stubGlobal('navigator', { product: 'Gecko' });
    void openSocket(target).catch(() => undefined);

    expect(FakeSocket.last.options?.headers).toEqual(target.headers);
  });
});

describe('openSocket', () => {
  it('tells the listeners when the socket closes after it opened', async () => {
    const opening = openSocket({ url: 'ws://host/phone' });
    FakeSocket.last.onopen();
    const link = await opening;
    const seen: string[] = [];
    link.closed(() => seen.push('closed'));

    FakeSocket.last.onclose();

    expect(seen).toEqual(['closed']);
  });

  it('closes a link that is already closed for a late listener', async () => {
    const opening = openSocket({ url: 'ws://host/phone' });
    FakeSocket.last.onopen();
    const link = await opening;
    FakeSocket.last.onclose();
    const seen: string[] = [];
    link.closed(() => seen.push('late'));

    expect(seen).toEqual(['late']);
  });
});

describe('a computer with several addresses', () => {
  it('tries the next address when the first cannot be reached', async () => {
    const opening = openSocket({ url: 'ws://10.0.0.2:1/phone', alternates: ['ws://ada-mac.local:1/phone'] });
    FakeSocket.last.onerror();
    await Promise.resolve();
    await Promise.resolve();
    FakeSocket.last.onopen();
    await opening;

    expect(FakeSocket.all.map((socket) => socket.url)).toEqual(['ws://10.0.0.2:1/phone', 'ws://ada-mac.local:1/phone']);
  });

  it('gives up on an address that never answers, and says it could not reach the computer', async () => {
    vi.useFakeTimers();
    const opening = openSocket({ url: 'ws://10.0.0.2:1/phone' });
    const failed = expect(opening).rejects.toThrow(/reach/i);
    await vi.advanceTimersByTimeAsync(CONNECT_TIMEOUT_MS + 1);

    await failed;
    expect(FakeSocket.last.closes).toBe(1);
  });

  it('reports the address that worked', async () => {
    let worked = '';
    const opening = openSocket({ url: 'ws://a/phone', alternates: ['ws://b/phone'], phone: { auth: PROVE, done: (_authed, url) => (worked = url) } });
    FakeSocket.last.onerror();
    await Promise.resolve();
    await Promise.resolve();
    FakeSocket.last.onopen();
    FakeSocket.last.hear({ kind: 'phone-challenge', challenge: 'c' });
    FakeSocket.last.hear(READY);
    await opening;

    expect(worked).toBe('ws://b/phone');
  });
});

describe('a link to a paired computer', () => {
  it('opens only once the computer accepted the key, and answers the challenge', async () => {
    const opening = openSocket({ url: 'ws://h/phone', phone: { auth: PROVE, done: () => undefined } });
    let opened = false;
    void opening.then(() => (opened = true));
    FakeSocket.last.onopen();
    FakeSocket.last.hear({ kind: 'phone-challenge', challenge: 'c1' });
    await Promise.resolve();

    expect(opened).toBe(false);
    expect(FakeSocket.last.sent).toEqual([{ kind: 'phone-proof', signature: 'sig' }]);

    FakeSocket.last.hear(READY);
    const link = await opening;

    expect(link.acks).toBe(true);
  });

  it('fails with the reason when the computer refuses the phone', async () => {
    const opening = openSocket({ url: 'ws://h/phone', phone: { auth: PROVE, done: () => undefined } });
    const failed = expect(opening).rejects.toBeInstanceOf(PairingLost);
    FakeSocket.last.onopen();
    FakeSocket.last.hear({ kind: 'phone-refused', reason: 'removed' });

    await failed;
    expect(FakeSocket.last.closes).toBe(1);
  });

  it('notices a computer that went to sleep: no answer to the ping closes the link', async () => {
    vi.useFakeTimers();
    const opening = openSocket({ url: 'ws://h/phone', phone: { auth: PROVE, done: () => undefined } });
    FakeSocket.last.onopen();
    FakeSocket.last.hear({ kind: 'phone-challenge', challenge: 'c' });
    FakeSocket.last.hear(READY);
    const link = await opening;
    const seen: string[] = [];
    link.closed(() => seen.push('closed'));

    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS);
    expect(FakeSocket.last.sent.at(-1)).toEqual({ kind: 'phone-ping' });
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS * 3);

    expect(seen).toEqual(['closed']);
  });

  const opened = async () => {
    vi.useFakeTimers();
    const opening = openSocket({ url: 'ws://h/phone', phone: { auth: PROVE, done: () => undefined } });
    FakeSocket.last.onopen();
    FakeSocket.last.hear({ kind: 'phone-challenge', challenge: 'c' });
    FakeSocket.last.hear(READY);
    const link = await opening;
    const seen: string[] = [];
    link.closed(() => seen.push('closed'));

    return { link, seen };
  };

  it('drops a computer that went silent within fifteen seconds', async () => {
    const { seen } = await opened();

    await vi.advanceTimersByTimeAsync(SILENT_DROP_MS + 1);

    expect(seen).toEqual(['closed']);
  });

  it('checks at once when the app comes back to the foreground, and drops a link that does not answer', async () => {
    const { link, seen } = await opened();
    const pings = () => FakeSocket.last.sent.filter((message) => message.kind === 'phone-ping').length;
    link.watching?.(false);
    link.watching?.(true);

    expect(pings()).toBe(1);
    await vi.advanceTimersByTimeAsync(CHECK_MS + 1);
    expect(seen).toEqual(['closed']);
  });

  it('keeps a link that answers the check on return', async () => {
    const { link, seen } = await opened();
    link.watching?.(true);
    FakeSocket.last.hear({ kind: 'phone-pong' });

    await vi.advanceTimersByTimeAsync(CHECK_MS + 1);

    expect(seen).toEqual([]);
  });

  it('sends no pings and never drops while the app is in the background', async () => {
    const { link, seen } = await opened();
    link.watching?.(false);
    const sentBefore = FakeSocket.last.sent.length;

    await vi.advanceTimersByTimeAsync(SILENT_DROP_MS * 4);

    expect(FakeSocket.last.sent.length).toBe(sentBefore);
    expect(seen).toEqual([]);
  });

  it('stays open while the computer answers', async () => {
    vi.useFakeTimers();
    const opening = openSocket({ url: 'ws://h/phone', phone: { auth: PROVE, done: () => undefined } });
    FakeSocket.last.onopen();
    FakeSocket.last.hear({ kind: 'phone-challenge', challenge: 'c' });
    FakeSocket.last.hear(READY);
    const link = await opening;
    const seen: string[] = [];
    link.closed(() => seen.push('closed'));

    for (let i = 0; i < 6; i++) {
      await vi.advanceTimersByTimeAsync(HEARTBEAT_MS);
      FakeSocket.last.hear({ kind: 'phone-pong' });
    }

    expect(seen).toEqual([]);
  });
});

describe('a link to the computer of the owner over the relay', () => {
  const OWNER = { url: 'wss://abcdefghij.relay.test/feega-host', owner: { grant: 'grant-1' } };

  it('opens only once the computer said it knows the owner, and then acknowledges and limits messages', async () => {
    const opening = openSocket(OWNER);
    let opened = false;
    void opening.then(() => (opened = true));
    FakeSocket.last.onopen();
    await Promise.resolve();

    expect(FakeSocket.last.sent).toEqual([{ kind: 'owner-hello', grant: 'grant-1' }]);
    expect(opened).toBe(false);

    FakeSocket.last.hear({ kind: 'owner-ready' });
    const link = await opening;

    expect(link.acks).toBe(true);
  });

  it('fails in words when the computer refuses the grant, and does not try other addresses', async () => {
    const opening = openSocket({ ...OWNER, alternates: ['wss://other/feega-host'] });
    const failed = expect(opening).rejects.toBeInstanceOf(OwnerRefused);
    FakeSocket.last.onopen();
    FakeSocket.last.hear({ kind: 'owner-refused', reason: 'not-the-owner' });

    await failed;
    expect(FakeSocket.all).toHaveLength(1);
  });

  it('notices a link that went quiet and closes it', async () => {
    vi.useFakeTimers();
    const opening = openSocket(OWNER);
    FakeSocket.last.onopen();
    FakeSocket.last.hear({ kind: 'owner-ready' });
    const link = await opening;
    const seen: string[] = [];
    link.closed(() => seen.push('closed'));

    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS * 4);

    expect(seen).toEqual(['closed']);
  });
});

class SealedFake extends FakeSocket {
  readyState = 1;
  handlers: Record<string, (() => void)[]> = {};
  addEventListener(type: string, handler: () => void) {
    (this.handlers[type] ??= []).push(handler);
  }
  emit(type: string) {
    this.handlers[type]?.forEach((handle) => handle());
  }
}

describe('why a computer could not be reached', () => {
  const UNREACHABLE = 'Could not reach the computer. Open Feega on it, check that both are online, then try again.';
  const SLOW = 'Could not reach the computer in time. Check your internet, then try again.';
  const HUNG_UP = 'The computer closed the connection. Restart Feega on it, then try again.';
  const SILENT = 'The computer did not answer. Restart Feega on it, then try again.';
  const SEALED = { url: 'wss://host/feega-host', seal: { hostKey: 'A'.repeat(43), hostId: 'abcdefghij' } };
  const PHONE = { url: 'ws://host/phone', phone: { auth: PROVE, done: () => undefined } };

  it('says nothing got through when the connection never opens', async () => {
    const failed = expect(openSocket({ url: 'ws://host/phone' })).rejects.toThrow(UNREACHABLE);
    FakeSocket.last.onerror();

    await failed;
  });

  it('says the connection is slow when it never opens in time', async () => {
    vi.useFakeTimers();
    const failed = expect(openSocket({ url: 'ws://host/phone' })).rejects.toThrow(SLOW);
    await vi.advanceTimersByTimeAsync(CONNECT_TIMEOUT_MS);

    await failed;
  });

  it('says the computer closed it when it closes before it is ready', async () => {
    const failed = expect(openSocket(PHONE)).rejects.toThrow(HUNG_UP);
    FakeSocket.last.onopen();
    FakeSocket.last.onclose();

    await failed;
  });

  it('says the computer did not answer when it opens and stays silent', async () => {
    vi.useFakeTimers();
    globalThis.WebSocket = SealedFake as never;
    const failed = expect(openSocket(SEALED)).rejects.toThrow(SILENT);
    (FakeSocket.last as SealedFake).emit('open');
    await vi.advanceTimersByTimeAsync(CONNECT_TIMEOUT_MS);

    await failed;
  });
});
