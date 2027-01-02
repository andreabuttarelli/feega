import { describe, expect, it } from 'vitest';
import { LinkFailure, type ComputerLine } from './computer-link';
import { HEARTBEAT_MS, SILENT_DROP_MS, computerLines, type ComputerRef } from './computer-lines';

type Message = { kind?: string; [field: string]: unknown };

class FakeClock {
  time = 0;
  private timers: { at: number; run: () => void; cancelled: boolean }[] = [];

  now = () => this.time;

  later = (ms: number, run: () => void) => {
    const timer = { at: this.time + ms, run, cancelled: false };
    this.timers.push(timer);

    return () => void (timer.cancelled = true);
  };

  pending = () => this.timers.filter((timer) => !timer.cancelled).length;

  advance(ms: number) {
    const target = this.time + ms;
    for (;;) {
      const due = this.timers.filter((timer) => !timer.cancelled && timer.at <= target).sort((a, b) => a.at - b.at)[0];
      if (!due) {
        break;
      }
      this.timers = this.timers.filter((timer) => timer !== due);
      this.time = Math.max(this.time, due.at);
      due.run();
    }
    this.time = target;
  }

  jump(ms: number) {
    this.time += ms;
  }
}

class FakeLine {
  sent: Message[] = [];
  closed = false;
  readonly ended: Promise<void>;
  private listeners = new Set<(message: Message) => void>();
  private finish = () => undefined as void;

  constructor() {
    this.ended = new Promise<void>((resolve) => {
      this.finish = () => resolve();
    });
  }

  say(message: Message) {
    this.sent.push(message);
  }

  next() {
    return new Promise<never>(() => undefined);
  }

  heard(listener: (message: Message) => void) {
    this.listeners.add(listener);

    return () => void this.listeners.delete(listener);
  }

  close() {
    this.closed = true;
    this.finish();
  }

  lost() {
    this.closed = true;
    this.finish();
  }

  push(message: Message) {
    this.listeners.forEach((listener) => listener(message));
  }

  pings() {
    return this.sent.filter((message) => message.kind === 'phone-ping').length;
  }
}

const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve();
  }
};

const openSource = () => {
  const calls: string[] = [];
  const opened: FakeLine[] = [];
  const queued: (FakeLine | Error)[] = [];

  return {
    calls,
    opened,
    add(line = new FakeLine()) {
      queued.push(line);

      return line;
    },
    fail(error: Error) {
      queued.push(error);
    },
    open: (computer: string) => {
      calls.push(computer);
      const next = queued.shift();
      if (next instanceof Error) {
        return Promise.reject(next);
      }
      const line = next ?? new FakeLine();
      opened.push(line);

      return Promise.resolve(line as unknown as ComputerLine);
    }
  };
};

const start = (initial: ComputerRef[] = [{ id: 'studio', name: 'Studio' }]) => {
  const clock = new FakeClock();
  const source = openSource();
  const changes: number[] = [];
  let listed = initial;
  const lines = computerLines({
    computers: () => listed,
    open: source.open,
    now: clock.now,
    later: clock.later,
    changed: () => void changes.push(clock.time)
  });

  return { clock, source, changes, lines, setComputers: (next: ComputerRef[]) => void (listed = next) };
};

const chats = (ids: string[]) => ids.map((id) => ({ id, agent: 'claude', title: id }));

const listMessage = (ids: string[], rail?: unknown) => ({ kind: 'ai-chats', chats: chats(ids), ...(rail !== undefined && { rail }) });

const RAIL = { groups: [{ id: 'g1', name: 'Work', chats: ['c1'] }], pins: ['c1'] };

const refusal = () => Object.assign(new Error(LinkFailure.Refused), { failure: LinkFailure.Refused });

describe('keeping a line open to every computer', () => {
  it('opens a line to each online computer and keeps the list it sends', async () => {
    const h = start();
    h.lines.sync();
    await flush();

    expect(h.source.calls).toEqual(['studio']);
    const line = h.source.opened[0];
    expect(line.sent).toEqual([{ kind: 'ai-list' }]);

    line.push(listMessage(['c1'], RAIL));

    expect(h.lines.all()).toEqual([{ computer: 'studio', name: 'Studio', chats: chats(['c1']), rail: RAIL, at: 0, online: true }]);
    expect(h.changes).toHaveLength(1);
  });

  it('replaces the list when the computer pushes a change by itself', async () => {
    const h = start();
    h.lines.sync();
    await flush();
    const line = h.source.opened[0];
    line.push(listMessage(['c1'], RAIL));

    line.push(listMessage(['c1', 'c2']));

    expect(h.lines.all()[0]).toMatchObject({ chats: chats(['c1', 'c2']), rail: undefined, online: true });
    expect(h.changes).toHaveLength(2);
    expect(line.sent.filter((message) => message.kind === 'ai-list')).toHaveLength(1);
  });

  it('does not say a list changed when the same list arrives twice', async () => {
    const h = start();
    h.lines.sync();
    await flush();
    const line = h.source.opened[0];
    line.push(listMessage(['c1'], RAIL));

    h.clock.advance(1_000);
    line.push(listMessage(['c1'], RAIL));

    expect(h.changes).toHaveLength(1);
  });

  it('keeps the last list offline while the line is lost, and brings it back', async () => {
    const h = start();
    h.lines.sync();
    await flush();
    const line = h.source.opened[0];
    line.push(listMessage(['c1'], RAIL));

    line.lost();
    await flush();

    expect(h.lines.all()[0]).toMatchObject({ chats: chats(['c1']), online: false });
    expect(h.changes).toHaveLength(2);

    h.clock.advance(1_000);
    await flush();

    expect(h.source.calls).toEqual(['studio', 'studio']);
    const again = h.source.opened[1];
    expect(again.sent[0]).toEqual({ kind: 'ai-list' });
    again.push(listMessage(['c1'], RAIL));
    expect(h.lines.all()[0]).toMatchObject({ online: true });
    expect(h.changes).toHaveLength(3);
  });

  it('tries again after 1, 2, 5, 10, then every 30 seconds', async () => {
    const h = start();
    h.lines.sync();
    await flush();
    h.source.opened[0].lost();
    await flush();

    for (const [index, delay] of [1_000, 2_000, 5_000, 10_000, 30_000, 30_000].entries()) {
      h.source.fail(new Error('down'));
      h.clock.advance(delay);
      await flush();
      expect(h.source.calls).toHaveLength(index + 2);
    }
  });

  it('drops a line that does not answer the ping and opens it again', async () => {
    const h = start();
    h.lines.sync();
    await flush();
    const line = h.source.opened[0];
    line.push(listMessage(['c1']));

    h.clock.advance(HEARTBEAT_MS);
    await flush();
    expect(line.pings()).toBe(1);

    h.clock.advance(SILENT_DROP_MS - HEARTBEAT_MS);
    await flush();

    expect(line.closed).toBe(true);
    expect(h.lines.all()[0]).toMatchObject({ online: false });
    h.clock.advance(1_000);
    await flush();
    expect(h.source.calls).toEqual(['studio', 'studio']);
  });

  it('keeps a line alive while the computer answers the ping', async () => {
    const h = start();
    h.lines.sync();
    await flush();
    const line = h.source.opened[0];

    for (let i = 0; i < 6; i += 1) {
      h.clock.advance(HEARTBEAT_MS);
      await flush();
      line.push({ kind: 'phone-pong' });
    }

    expect(line.closed).toBe(false);
    expect(h.source.calls).toEqual(['studio']);
  });

  it('opens at once when the clock jumped while it waited to retry', async () => {
    const h = start();
    h.lines.sync();
    await flush();
    h.source.opened[0].lost();
    await flush();

    h.clock.jump(120_000);
    h.clock.advance(0);
    await flush();

    expect(h.source.calls).toEqual(['studio', 'studio']);
  });

  it('opens at once when the clock jumped while the line was open', async () => {
    const h = start();
    h.lines.sync();
    await flush();
    const line = h.source.opened[0];

    h.clock.jump(120_000);
    h.clock.advance(0);
    await flush();

    expect(line.closed).toBe(true);
    expect(h.source.calls).toEqual(['studio', 'studio']);
  });

  it('waits for the next sync after a final refusal', async () => {
    const h = start();
    h.source.fail(refusal());
    h.lines.sync();
    await flush();

    expect(h.source.calls).toEqual(['studio']);
    h.clock.advance(120_000);
    await flush();
    expect(h.source.calls).toEqual(['studio']);
    expect(h.clock.pending()).toBe(0);

    h.lines.sync();
    await flush();

    expect(h.source.calls).toEqual(['studio', 'studio']);
  });

  it('closes the line of a computer that is gone and opens it at once when it comes back', async () => {
    const h = start();
    h.lines.sync();
    await flush();
    const line = h.source.opened[0];
    line.push(listMessage(['c1']));

    h.setComputers([]);
    h.lines.sync();

    expect(line.closed).toBe(true);
    expect(h.lines.all()[0]).toMatchObject({ online: false, chats: chats(['c1']) });
    expect(h.changes).toHaveLength(2);
    expect(h.clock.pending()).toBe(0);
    h.clock.advance(120_000);
    await flush();
    expect(h.source.calls).toEqual(['studio']);

    h.setComputers([{ id: 'studio', name: 'Studio' }]);
    h.lines.sync();
    await flush();

    expect(h.source.calls).toEqual(['studio', 'studio']);
  });

  it('says only through an open line and lets ears hear pushed messages', async () => {
    const h = start();
    const heard: Message[] = [];
    expect(h.lines.say('studio', { kind: 'ai-list' })).toBe(false);
    const stop = h.lines.hear('studio', (message) => void heard.push(message));
    h.lines.sync();
    await flush();
    const line = h.source.opened[0];

    expect(h.lines.say('studio', { kind: 'ai-send', text: 'hi' })).toBe(true);
    expect(line.sent).toContainEqual({ kind: 'ai-send', text: 'hi' });
    line.push(listMessage(['c1']));
    line.push({ kind: 'ai-event', chat: 'c1' });
    expect(heard.map((message) => message.kind)).toEqual(['ai-chats', 'ai-event']);

    stop();
    line.push({ kind: 'ai-event', chat: 'c1' });
    expect(heard).toHaveLength(2);
  });

  it('closes everything and leaves no timer when stopped', async () => {
    const h = start([
      { id: 'studio', name: 'Studio' },
      { id: 'lab', name: 'Lab' }
    ]);
    h.lines.sync();
    await flush();
    const [studio, lab] = h.source.opened;
    studio.push(listMessage(['c1']));
    studio.lost();
    await flush();
    expect(h.clock.pending()).toBe(2);

    h.lines.stop();

    expect(lab.closed).toBe(true);
    expect(h.clock.pending()).toBe(0);
    expect(h.lines.all()).toEqual([]);
    h.lines.sync();
    await flush();
    h.clock.advance(120_000);
    await flush();
    expect(h.source.calls).toEqual(['studio', 'lab']);
  });
});
