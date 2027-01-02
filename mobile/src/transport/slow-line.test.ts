import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forPhone } from '../../../packages/share-protocol/src/phone-diet';
import { HEARTBEAT_MS, SILENT_DROP_MS, openSocket } from './socket-link';

const BYTES_PER_SECOND = 250_000;
const DELAY_MS = 150;
const TEN_MINUTES = 600_000;

class SlowSocket {
  static last: SlowSocket;
  static answer: (message: any) => string[] = () => [];
  onopen: () => void = () => undefined;
  onerror: () => void = () => undefined;
  onclose: () => void = () => undefined;
  onmessage: (event: { data: string }) => void = () => undefined;
  closed = false;
  private free = 0;
  constructor() {
    SlowSocket.last = this;
  }
  send(text: string) {
    const message = JSON.parse(text);
    const replies = message.kind === 'phone-ping' ? ['{"kind":"phone-pong"}'] : SlowSocket.answer(message);
    replies.forEach((data) => {
      this.free = Math.max(this.free, Date.now() + DELAY_MS) + (data.length / BYTES_PER_SECOND) * 1000;
      setTimeout(() => !this.closed && this.onmessage({ data }), this.free - Date.now());
    });
  }
  close() {
    this.closed = true;
  }
}

const original = globalThis.WebSocket;
const record = Array.from({ length: 300 }, (_, at) => ({ kind: 'agent', text: `${at} ${'word '.repeat(2000)}` }));
const whole = JSON.stringify({ kind: 'ai-chat', chat: 'c', epoch: 'e', seq: 1, items: record });

beforeEach(() => {
  vi.useFakeTimers();
  globalThis.WebSocket = SlowSocket as never;
});

afterEach(() => {
  globalThis.WebSocket = original;
  vi.useRealTimers();
});

const opened = async (answer: (message: any) => string[]) => {
  SlowSocket.answer = answer;
  const opening = openSocket({ url: 'ws://host/phone' });
  SlowSocket.last.onopen();
  const link = await opening;
  let chatAt: number | null = null;
  let drops = 0;
  const from = Date.now();
  link.listen((message) => message.kind === 'ai-chat' && (chatAt ??= Date.now() - from));
  link.closed(() => drops++);

  return { link, drops: () => drops, chatAt: () => chatAt };
};

describe('a 3 MB chat on a 2 Mbit line', () => {
  it('from a computer that sends it whole, the line is not dropped while it travels', async () => {
    const seen = await opened((message) => (message.kind === 'ai-open' ? [whole] : []));

    seen.link.send({ kind: 'ai-open', chat: 'c' });
    seen.link.watching?.(true);
    await vi.advanceTimersByTimeAsync(TEN_MINUTES);

    expect(whole.length).toBeGreaterThan(3_000_000);
    expect(seen.drops()).toBe(0);
    expect(seen.chatAt()).toBeGreaterThan(12_000);
  });

  it('from a computer that knows phones, the first text comes within a second', async () => {
    const seen = await opened((message) => (message.kind === 'ai-open' ? forPhone(whole, 'm') : []));

    seen.link.send({ kind: 'ai-open', chat: 'c' });
    seen.link.watching?.(true);
    await vi.advanceTimersByTimeAsync(TEN_MINUTES);

    expect(seen.drops()).toBe(0);
    expect(seen.chatAt()).toBeLessThan(1_000);
  });
});

describe('a chat the computer refuses to open', () => {
  it('does not keep a dead line waiting', async () => {
    const seen = await opened((message) => (message.kind === 'ai-open' ? ['{"kind":"message-refused","of":"ai-open"}'] : []));

    seen.link.watching?.(true);
    seen.link.send({ kind: 'ai-open', chat: 'c' });
    await vi.advanceTimersByTimeAsync(1_000);
    SlowSocket.last.closed = true;
    await vi.advanceTimersByTimeAsync(SILENT_DROP_MS + HEARTBEAT_MS);

    expect(seen.drops()).toBe(1);
  });
});
