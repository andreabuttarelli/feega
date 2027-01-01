import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { CloseCode } from '../../../packages/share-protocol/src/close';
import { CONNECT_LIMIT_MS, RECONNECT_BASE_MS, RECONNECT_MAX_MS, backoffMs, reconnectingLink, type Receipts, type SocketLike } from './socket-link';

class FakeSocket implements SocketLike {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  readyState = 0;
  sent: string[] = [];
  handlers: Record<string, ((event: { data?: string; code?: number }) => void)[]> = {};
  addEventListener(type: string, handler: (event: { data?: string; code?: number }) => void) {
    (this.handlers[type] ??= []).push(handler);
  }
  send(text: string) {
    this.sent.push(text);
  }
  fire(type: string, data?: string, code?: number) {
    this.handlers[type]?.forEach((handler) => handler({ data, code }));
  }
  open() {
    this.readyState = FakeSocket.OPEN;
    this.fire('open');
  }
  closed = false;
  close() {
    this.closed = true;
  }
  drop(code?: number) {
    this.readyState = 3;
    this.fire('close', undefined, code);
  }
}

function setup(receipts?: Receipts<{ n: number }, { kind: string }>) {
  const sockets: FakeSocket[] = [];
  const timers: { run: () => void; ms: number }[] = [];
  const states: string[] = [];
  const heard: unknown[] = [];
  const link = reconnectingLink<{ n: number }, { kind: string }>({
    connect: () => {
      const socket = new FakeSocket();
      sockets.push(socket);

      return socket;
    },
    after: (run, ms) => void timers.push({ run, ms }),
    onState: (state) => states.push(state),
    receipts
  });
  link.listen((message) => heard.push(message));

  return { sockets, timers, states, heard, link };
}

describe('a connection attempt that hangs', () => {
  const hanging = () => {
    vi.useFakeTimers();
    const made = setup();
    onTestFinished(() => void vi.useRealTimers());

    return made;
  };

  it('is given up, closed and tried again', () => {
    const { sockets, timers, states, link } = hanging();
    link.send({ n: 1 });

    vi.advanceTimersByTime(CONNECT_LIMIT_MS);
    timers[0].run();
    sockets[1].open();

    expect(states).toEqual(['closed', 'open']);
    expect(sockets[0].closed).toBe(true);
    expect(sockets[1].sent).toEqual(['{"n":1}']);
  });

  it('cannot come back once another one took its place', () => {
    const { sockets, timers, states, heard } = hanging();
    vi.advanceTimersByTime(CONNECT_LIMIT_MS);

    sockets[0].open();
    sockets[0].fire('message', '{"kind":"late"}');
    sockets[0].drop();

    expect([states, heard, timers.length]).toEqual([['closed'], [], 1]);
  });

  it('leaves an open connection alone', () => {
    const { sockets, timers, states } = hanging();
    sockets[0].open();

    vi.advanceTimersByTime(CONNECT_LIMIT_MS * 3);

    expect([states, timers.length]).toEqual([['open'], 0]);
  });
});

describe('the editor socket link', () => {
  it('holds what is sent before the socket opens, then sends it in order', () => {
    const { sockets, link } = setup();

    link.send({ n: 1 });
    link.send({ n: 2 });
    sockets[0].open();

    expect(sockets[0].sent).toEqual(['{"n":1}', '{"n":2}']);
  });

  it('holds what is sent while the host sleeps and replays it in order when a new socket opens', () => {
    const { sockets, timers, link } = setup();
    sockets[0].open();
    sockets[0].drop();

    link.send({ n: 3 });
    link.send({ n: 4 });
    timers[0].run();
    sockets[1].open();

    expect(sockets[0].sent).toEqual([]);
    expect(sockets[1].sent).toEqual(['{"n":3}', '{"n":4}']);
  });

  it('connects at once when told the host is back, and only once', () => {
    const { sockets, timers, link } = setup();
    sockets[0].open();
    sockets[0].drop();

    link.hurry();
    timers[0].run();
    link.hurry();

    expect(sockets).toHaveLength(2);
  });

  it('sends an edit again after a reconnect until the host answers it', () => {
    const { sockets, timers, link, heard } = setup({ idOf: ({ n }) => (n === 7 ? 'seven' : null), tagged: (message, edit, sent) => ({ ...message, edit, sent }), answered: (message) => (message.kind === 'answered' ? 'seven' : null) });
    sockets[0].open();
    link.send({ n: 7 });
    link.send({ n: 8 });
    sockets[0].drop();
    timers[0].run();
    sockets[1].open();

    expect(sockets[1].sent).toEqual(['{"n":7,"edit":"seven","sent":"again"}']);

    sockets[1].fire('message', '{"kind":"answered"}');
    sockets[1].drop();
    timers[1].run();
    sockets[2].open();

    expect(sockets[2].sent).toEqual([]);
    expect(heard).toEqual([]);
  });

  it('gives a message to every listener even when one of them fails', () => {
    vi.useFakeTimers();
    const { sockets, link, heard } = setup();
    const later: unknown[] = [];
    link.listen(() => {
      throw new Error('no such kind');
    });
    link.listen((message) => later.push(message));
    sockets[0].open();

    sockets[0].fire('message', '{"kind":"swipes"}');

    expect(later).toEqual([{ kind: 'swipes' }]);
    expect(heard).toEqual([{ kind: 'swipes' }]);
    expect(() => vi.runAllTimers()).toThrow('no such kind');
    vi.useRealTimers();
  });

  it('does not send an edit twice: what was written to an open socket is not queued again', () => {
    const { sockets, timers, link } = setup();
    sockets[0].open();
    link.send({ n: 1 });
    sockets[0].drop();
    timers[0].run();
    sockets[1].open();

    expect(sockets[1].sent).toEqual([]);
  });

  it('tries again with a growing delay, capped, and starts over after a good connection', () => {
    const { sockets, timers } = setup();

    sockets[0].drop();
    timers[0].run();
    sockets[1].drop();
    timers[1].run();
    sockets[2].drop();

    expect(timers.map((timer) => timer.ms)).toEqual([backoffMs(0), backoffMs(1), backoffMs(2)]);

    timers[2].run();
    sockets[3].open();
    sockets[3].drop();

    expect(timers[3].ms).toBe(backoffMs(0));
  });

  it('reports the link state, so the page can show the host is away', () => {
    const { sockets, timers, states } = setup();

    sockets[0].open();
    sockets[0].drop();
    timers[0].run();
    sockets[1].open();

    expect(states).toEqual(['open', 'closed', 'open']);
  });

  it('stops reconnecting and reports the end when the relay closed the session', () => {
    const { sockets, timers, states } = setup();
    sockets[0].open();

    sockets[0].drop(CloseCode.Closed);

    expect(timers).toEqual([]);
    expect(states).toEqual(['open', 'ended']);
  });

  it('keeps listening across sockets', () => {
    const { sockets, timers, heard } = setup();
    sockets[0].open();
    sockets[0].fire('message', '{"kind":"a"}');
    sockets[0].drop();
    timers[0].run();
    sockets[1].open();
    sockets[1].fire('message', '{"kind":"b"}');

    expect(heard).toEqual([{ kind: 'a' }, { kind: 'b' }]);
  });
});

describe('the reconnect delay', () => {
  it('doubles from the base up to the cap', () => {
    expect(backoffMs(0)).toBe(RECONNECT_BASE_MS);
    expect(backoffMs(1)).toBe(RECONNECT_BASE_MS * 2);
    expect(backoffMs(20)).toBe(RECONNECT_MAX_MS);
  });

  it('uses the fixed retry delay while opening and resumes backoff afterwards', () => {
    let opening = true;
    const sockets: FakeSocket[] = [];
    const timers: { run: () => void; ms: number }[] = [];
    reconnectingLink<{ n: number }, { kind: string }>({
      connect: () => {
        const socket = new FakeSocket();
        sockets.push(socket);

        return socket;
      },
      after: (run, ms) => void timers.push({ run, ms }),
      onState: () => undefined,
      retryMs: () => (opening ? 300 : null)
    });

    sockets[0].drop();
    timers[0].run();
    sockets[1].drop();
    opening = false;
    timers[1].run();
    sockets[2].drop();

    expect(timers.map((timer) => timer.ms)).toEqual([300, 300, backoffMs(0)]);
  });
});
