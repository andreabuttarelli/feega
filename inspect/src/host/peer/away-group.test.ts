import { describe, expect, it } from 'vitest';
import { groupLink } from '../chats/group-link';
import { GroupCall, type GroupAway, type GroupCard, type GroupNote, type GroupReply, type Spent } from '../ai/group-messages';
import { awayGroup, GROUP_OFFLINE } from './away-group';
import type { ComputerLine } from './computer-link';
import { groupCalls, type GroupCalls } from './group-calls';

type Wire = { kind?: string; [field: string]: unknown };

class FakeClock {
  time = 0;
  private timers: { at: number; run: () => void; cancelled: boolean }[] = [];

  now = () => this.time;

  later = (ms: number, run: () => void) => {
    const timer = { at: this.time + ms, run, cancelled: false };
    this.timers.push(timer);

    return () => void (timer.cancelled = true);
  };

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
}

class FakeLine {
  sent: Wire[] = [];
  closed = false;
  readonly ended: Promise<void>;
  onSay: (message: Wire) => void = () => undefined;
  private listeners = new Set<(message: Wire) => void>();
  private finish = () => undefined as void;

  constructor() {
    this.ended = new Promise<void>((resolve) => {
      this.finish = () => resolve();
    });
  }

  say(message: Wire) {
    this.sent.push(message);
    this.onSay(message);
  }

  next() {
    return new Promise<never>(() => undefined);
  }

  heard(listener: (message: Wire) => void) {
    this.listeners.add(listener);

    return () => void this.listeners.delete(listener);
  }

  push(message: Wire) {
    this.listeners.forEach((listener) => listener(message));
  }

  close() {
    this.closed = true;
    this.finish();
  }

  lost() {
    this.closed = true;
    this.finish();
  }
}

const flush = async () => {
  for (let i = 0; i < 20; i += 1) {
    await Promise.resolve();
  }
};

const eventually = async (check: () => boolean) => {
  for (let tries = 0; !check(); tries += 1) {
    if (tries > 500) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
    await flush();
  }
};

const respond = (data: unknown) => new Response(JSON.stringify(data), { status: 200 });

const fakeSend = (handler: (url: URL, body: Record<string, unknown>) => unknown): typeof fetch =>
  (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};

    return respond(await handler(url, body));
  }) as typeof fetch;

const EDITOR = { projectRoot: '/tmp/shop', port: 4001, token: 't', pid: 1, lastActiveAt: 0 };
const CARD: GroupCard = { chat: 'chat-b', project: '0123456789abcdef', projectName: 'Shop', name: 'Shop', face: { shape: 'round', color: 'red', face: 'happy' }, provider: 'opencode' };
const GENESIS: GroupCard = { ...CARD, chat: 'chat-a', name: 'Genesis' };
const NOTE: GroupNote = { from: GENESIS, to: CARD.chat, text: 'hello', run: 'run-1', origin: GENESIS.chat, chats: [GENESIS.chat], messages: 1 };

const hosts = (machines: unknown[]) => fakeSend(() => ({ machines }));

const wireLine = (port: GroupCalls, line = new FakeLine()) => {
  line.onSay = (message) => {
    if (message.kind !== 'group-call') {
      return;
    }
    void port.answer(message.call as GroupCall, message.body).then((body) => {
      if (!line.closed) {
        line.push({ kind: 'group-answer', cid: message.cid, body });
      }
    });
  };

  return line;
};

const makeAway = (clock: FakeClock, open: (computer: string) => Promise<ComputerLine>, machines: unknown[] = [{ id: 'b', name: 'B', kind: 'own', isOwner: true, paired: true, online: true }]) =>
  awayGroup({ base: 'https://web.test', token: async () => 'bearer', ownId: 'a', name: 'A', keys: '/tmp/links.json', open, fetch: hosts(machines), now: clock.now, later: clock.later });

const localB = (over: { reply?: () => Promise<GroupReply> | GroupReply; spent?: Spent | null; away?: GroupAway } = {}) => {
  const stops: string[] = [];
  let delivered: GroupNote | null = null;
  const send = fakeSend((url, body) => {
    if (url.pathname === '/group/chat') {
      return { card: body.chat === CARD.chat ? CARD : null };
    }
    if (url.pathname === '/group/deliver') {
      delivered = body as unknown as GroupNote;

      return { ok: true, handle: 'h1' };
    }
    if (url.pathname === '/team/reply') {
      return (over.reply ?? (() => ({ reply: 'Hello' })))();
    }
    if (url.pathname === '/group/spend') {
      return { spent: over.spent ?? { messages: 4, stopped: false } };
    }
    if (url.pathname === '/group/stop') {
      stops.push(String(body.run));

      return { ok: true };
    }

    return {};
  });
  const link = groupLink({ settings: () => JSON.stringify({ chatRail: { groups: [{ id: 'g', name: null, chats: [GENESIS.chat, CARD.chat] }], pins: [] } }), editors: () => [EDITOR], keeper: 'me', send, away: over.away });

  return { link, port: groupCalls(link), stops, delivered: () => delivered };
};

describe('a group link across computers', () => {
  it('finds a chat on the other computer and exchanges its message and reply', async () => {
    const clock = new FakeClock();
    const there = localB();
    const opened: FakeLine[] = [];
    const open = async () => {
      const line = wireLine(there.port);
      opened.push(line);

      return line as unknown as ComputerLine;
    };
    const away = makeAway(clock, open);
    const here = groupLink({ settings: () => null, editors: () => [], away });

    await expect(here.find(CARD.chat)).resolves.toMatchObject({ chat: CARD.chat, open: true, computer: 'b' });
    await expect(here.deliver(NOTE)).resolves.toEqual({ ok: true, handle: 'h1' });
    await expect(here.answer(CARD.chat, 'h1')).resolves.toEqual({ reply: 'Hello' });

    expect(opened).toHaveLength(1);
    expect(opened[0].sent.map((message) => message.call)).toEqual([GroupCall.Chat, GroupCall.Deliver, GroupCall.Reply]);
    expect(there.delivered()).toEqual(NOTE);
  });

  it('asks the same handle again when the line drops during the wait, and the reply arrives', async () => {
    const clock = new FakeClock();
    let resolveReply = () => undefined as void;
    const waiting = new Promise<GroupReply>((resolve) => (resolveReply = () => resolve({ reply: 'After drop' })));
    let started = () => undefined as void;
    const asked = new Promise<void>((resolve) => (started = resolve));
    const there = localB({
      reply: () => {
        started();

        return waiting;
      }
    });
    const opened: FakeLine[] = [];
    const open = async () => {
      const line = wireLine(there.port);
      opened.push(line);

      return line as unknown as ComputerLine;
    };
    const away = makeAway(clock, open);
    const here = groupLink({ settings: () => null, editors: () => [], away });

    const pending = here.answer(CARD.chat, 'h1');
    await asked;
    await eventually(() => opened.length === 1);
    opened[0].lost();
    await eventually(() => opened.length === 2 && opened[1].sent.some((message) => message.call === GroupCall.Reply));
    resolveReply();

    await expect(pending).resolves.toEqual({ reply: 'After drop' });
    const handles = opened.flatMap((line) => line.sent.filter((message) => message.call === GroupCall.Reply).map((message) => (message.body as { handle: string }).handle));
    expect(handles).toEqual(['h1', 'h1']);
  });

  it('says its computer is off after sixty seconds when it goes away while waiting', async () => {
    const clock = new FakeClock();
    let started = () => undefined as void;
    let resolveReply = (_reply: GroupReply) => undefined as void;
    const asked = new Promise<void>((resolve) => (started = resolve));
    const there = localB({
      reply: () => {
        started();

        return new Promise<GroupReply>((resolve) => (resolveReply = resolve));
      }
    });
    let off = false;
    const opened: FakeLine[] = [];
    const open = async () => {
      if (off) {
        throw new Error('off');
      }
      const line = wireLine(there.port);
      opened.push(line);

      return line as unknown as ComputerLine;
    };
    const away = makeAway(clock, open);
    const here = groupLink({ settings: () => null, editors: () => [], away });
    const pending = here.answer(CARD.chat, 'h1');
    await asked;
    await eventually(() => opened.length === 1);
    off = true;
    opened[0].lost();

    for (let step = 0; step < 62; step += 1) {
      clock.advance(1000);
      await flush();
    }

    await expect(pending).resolves.toEqual({ error: GROUP_OFFLINE });
    resolveReply({ reply: 'late' });
  });

  it('keeps one budget and stops the other computer through the same link', async () => {
    const clock = new FakeClock();
    const there = localB({ spent: { messages: 4, stopped: false } });
    const opened: FakeLine[] = [];
    const open = async () => {
      const line = wireLine(there.port);
      opened.push(line);

      return line as unknown as ComputerLine;
    };
    const away = makeAway(clock, open);
    const here = groupLink({ settings: () => null, editors: () => [], away });

    await expect(here.spend(CARD.chat, 'run-1')).resolves.toEqual({ messages: 4, stopped: false });
    await here.stop(CARD.chat, 'run-1');

    expect(there.stops).toEqual(['run-1']);
  });

  it('never forwards a call to a third computer from the answering side', async () => {
    const clock = new FakeClock();
    const third: string[] = [];
    const thirdAway: GroupAway = {
      find: async (chat) => {
        third.push(chat);

        return null;
      },
      ask: async (chat) => {
        third.push(chat);

        return null;
      }
    };
    const there = localB({ away: thirdAway });
    const opened: FakeLine[] = [];
    const open = async () => {
      const line = wireLine(there.port);
      opened.push(line);

      return line as unknown as ComputerLine;
    };
    const away = makeAway(clock, open);
    const here = groupLink({ settings: () => null, editors: () => [], away });

    await expect(here.deliver({ ...NOTE, to: 'chat-c' })).resolves.toMatchObject({ ok: false });
    expect(third).toEqual([]);
  });
});
