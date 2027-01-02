import { describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { AiState, SOCKET_PATH, ToHost, ToView, type HostMessage, type ViewMessage } from '../../messages';
import { AgentEventKind } from '../ai/agent-session';
import { editorServer } from '../editor-server';
import type { Transport } from '../platform';
import { Place } from '../share/standing';
import { CONTEXT_HEADER, enroll } from '../share/visitor-registry';
import type { ComputerLine } from './computer-link';
import { farChats, type FarDeps } from './far-chats';
import { HEARTBEAT_MS, SILENT_DROP_MS } from './line-watch';

type Message = { kind?: string; [field: string]: unknown };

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
}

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

const until = async (check: () => boolean, limit = 1000) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > limit) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
};

const start = (queued: (FakeLine | Error)[] = [], over: Partial<FarDeps> = {}) => {
  const panel: ViewMessage[] = [];
  const local: HostMessage[] = [];
  let wrapped: ((message: HostMessage) => unknown) | null = null;
  const base: Transport = { send: (message) => void panel.push(message), receive: (handle) => void (wrapped = handle) };
  const lines: FakeLine[] = [];
  const opens: string[] = [];
  const remaining = [...queued];
  const far = farChats(base, {
    base: 'https://web.test',
    token: async () => 'bearer',
    name: 'Laptop',
    keys: '/tmp/links.json',
    retry: [10],
    open: async (computer) => {
      opens.push(computer);
      const next = remaining.shift();
      if (next instanceof Error) {
        throw next;
      }
      const line = next ?? new FakeLine();
      lines.push(line);

      return line as unknown as ComputerLine;
    },
    ...over
  });
  far.transport.receive((message) => void local.push(message));

  return { panel, local, lines, opens, far, fromPanel: (message: HostMessage) => wrapped!(message), stop: far.stop };
};

const open = (chat: string, request = 'r1'): HostMessage => ({ kind: ToHost.AiOpen, chat, request });
const send = (chat: string, over: Partial<Message> = {}): HostMessage => ({ kind: ToHost.AiSend, chat, text: 'fix it', context: null, images: [], mid: 'm1', ...over }) as HostMessage;

const real = async (place = Place.CloudMachine, over: Partial<FarDeps> = {}) => {
  const server = await editorServer('.', 0, undefined, null, { read: () => null, write: () => undefined }, undefined, place);
  const line = new FakeLine();
  const opens: string[] = [];
  const local: HostMessage[] = [];
  const far = farChats(server.transport, {
    base: 'https://web.test',
    token: async () => 'bearer',
    name: 'Laptop',
    keys: '/tmp/links.json',
    retry: [10],
    open: async (computer) => {
      opens.push(computer);

      return line as unknown as ComputerLine;
    },
    ...over
  });
  far.transport.receive((message) => void local.push(message));
  const origin = server.url.slice(0, -1);
  const connect = async (headers: Record<string, string> = {}) => {
    const socket = new WebSocket(`${server.url.replace('http', 'ws')}${SOCKET_PATH.slice(1)}`, { headers: { origin, ...headers } });
    await new Promise<void>((resolve, reject) => {
      socket.once('open', resolve);
      socket.once('error', reject);
    });
    const heard: ViewMessage[] = [];
    socket.on('message', (data) => heard.push(JSON.parse(String(data)) as ViewMessage));

    return { socket, heard, say: (message: object) => socket.send(JSON.stringify(message)) };
  };
  const host = await connect();
  const enrolled = enroll({ userId: 'vera', name: 'Vera', role: 'editor' });
  const visitor = await connect({ [CONTEXT_HEADER]: enrolled.header });
  const stop = async () => {
    far.stop();
    host.socket.close();
    visitor.socket.close();
    await server.close();
  };

  return { server, far, line, opens, local, host, visitor, enrolled, stop };
};

describe('a chat of another computer', () => {
  it('opens, streams and sends under the far id', async () => {
    const line = new FakeLine();
    const h = start([line]);

    h.fromPanel(open('far:h1:c1'));

    await until(() => line.sent.some((message) => message.kind === 'ai-open'));
    expect(h.opens).toEqual(['h1']);
    expect(line.sent[0]).toEqual({ kind: 'ai-open', chat: 'c1', request: 'r1' });

    line.push({ kind: 'ai-chat', chat: 'c1', request: 'r1', agent: 'claude', state: AiState.Ready, items: [{ kind: 'user', text: 'hi' }], modes: [], mode: null, configs: [], epoch: 'e1', seq: 1 });
    expect(h.panel).toContainEqual(expect.objectContaining({ kind: ToView.AiChat, chat: 'far:h1:c1', request: 'r1', items: [{ kind: 'user', text: 'hi' }] }));

    line.push({ kind: 'ai-change', chat: 'c1', epoch: 'e1', change: { seq: 2, at: 1, remove: 0, add: [{ kind: 'agent', text: 'hello' }] } });
    expect(h.panel).toContainEqual(expect.objectContaining({ kind: ToView.AiChange, chat: 'far:h1:c1' }));

    h.fromPanel(send('far:h1:c1'));
    expect(line.sent).toContainEqual(expect.objectContaining({ kind: 'ai-send', chat: 'c1', text: 'fix it', mid: 'm1', cid: 'm1' }));

    line.push({ kind: 'phone-ack', cid: 'm1' });
    expect(h.panel).toContainEqual(expect.objectContaining({ kind: 'phone-ack', chat: 'far:h1:c1', cid: 'm1' }));
    expect(h.local).toEqual([]);
    h.stop();
  });

  it('pings an open line and drops it after the silence time when nothing answers', async () => {
    const clock = new FakeClock();
    const line = new FakeLine();
    const h = start([line], { now: clock.now, later: clock.later });
    h.fromPanel(open('far:h1:c1'));
    await until(() => line.sent.some((message) => message.kind === 'ai-open'));

    clock.advance(HEARTBEAT_MS);
    expect(line.sent.filter((message) => message.kind === 'phone-ping')).toHaveLength(1);

    clock.advance(SILENT_DROP_MS - HEARTBEAT_MS);
    expect(line.closed).toBe(true);
    expect(h.panel).toContainEqual(expect.objectContaining({ kind: ToView.AiState, chat: 'far:h1:c1', state: AiState.Idle }));
    expect(h.panel).toContainEqual(expect.objectContaining({ kind: ToView.AiEvent, chat: 'far:h1:c1', event: { kind: AgentEventKind.Notice, text: 'That computer is off.' } }));
    h.stop();
  });

  it('answers a permission and carries pictures both ways', async () => {
    const line = new FakeLine();
    const h = start([line]);
    h.fromPanel(open('far:h1:c1'));
    await until(() => line.sent.length > 0);
    line.push({ kind: 'ai-chat', chat: 'c1', request: 'r1', agent: 'claude', state: AiState.Ready, items: [], modes: [], mode: null, configs: [], epoch: 'e1', seq: 1 });

    line.push({ kind: 'ai-event', chat: 'c1', event: { kind: AgentEventKind.Permission, id: 'p1', tool: { id: 't1', title: 'run', status: 'pending' }, options: [{ id: 'allow', label: 'Allow' }, { id: 'deny', label: 'Deny' }] } });
    expect(h.panel).toContainEqual(expect.objectContaining({ kind: ToView.AiEvent, chat: 'far:h1:c1' }));

    h.fromPanel({ kind: ToHost.AiAnswer, id: 'p1', optionId: 'allow', chat: 'far:h1:c1' });
    expect(line.sent).toContainEqual({ kind: 'ai-answer', id: 'p1', optionId: 'allow', chat: 'c1' });

    const picture = { mimeType: 'image/png', data: 'iVBORw0KGgo=' };
    h.fromPanel(send('far:h1:c1', { mid: 'm2', images: [picture] }));
    expect(line.sent).toContainEqual(expect.objectContaining({ kind: 'ai-send', chat: 'c1', images: [picture] }));

    h.fromPanel({ kind: ToHost.AiImageGet, image: { hash: 'h1', mimeType: 'image/png' }, chat: 'far:h1:c1' });
    expect(line.sent).toContainEqual({ kind: 'ai-image-get', image: { hash: 'h1', mimeType: 'image/png' }, chat: 'c1' });
    line.push({ kind: 'ai-image-data', chat: 'c1', hash: 'h1', mimeType: 'image/png', data: picture.data });
    expect(h.panel).toContainEqual(expect.objectContaining({ kind: ToView.AiImageData, chat: 'far:h1:c1', data: picture.data }));
    h.stop();
  });

  it('resumes after a cut in the middle of an answer without losing or doubling it', async () => {
    const first = new FakeLine();
    const second = new FakeLine();
    const h = start([first, second]);
    h.fromPanel(open('far:h1:c1'));
    await until(() => first.sent.length > 0);
    first.push({ kind: 'ai-chat', chat: 'c1', request: 'r1', agent: 'claude', state: AiState.Busy, items: [{ kind: 'user', text: 'hi' }], modes: [], mode: null, configs: [], epoch: 'e', seq: 1 });
    first.push({ kind: 'ai-change', chat: 'c1', epoch: 'e', change: { seq: 2, at: 1, remove: 0, add: [{ kind: 'agent', text: 'hel' }] } });

    first.lost();
    await until(() => h.opens.length === 2);
    expect(h.panel).toContainEqual(expect.objectContaining({ kind: ToView.AiState, chat: 'far:h1:c1', state: AiState.Idle }));
    expect(h.panel).toContainEqual(expect.objectContaining({ kind: ToView.AiEvent, chat: 'far:h1:c1', event: { kind: AgentEventKind.Notice, text: 'That computer is off.' } }));

    await until(() => second.sent.some((message) => message.kind === 'ai-open'));
    expect(second.sent.find((message) => message.kind === 'ai-open')).toEqual({ kind: 'ai-open', chat: 'c1', have: { epoch: 'e', seq: 2 } });

    second.push({ kind: 'ai-chat', chat: 'c1', state: AiState.Ready, agent: 'claude', items: [], changes: [{ seq: 3, at: 1, remove: 1, add: [{ kind: 'agent', text: 'hello' }] }], epoch: 'e', seq: 3, modes: [], mode: null, configs: [] });
    const snaps = h.panel.filter((message) => message.kind === ToView.AiChat) as { items: unknown[] }[];
    expect(snaps.at(-1)!.items).toEqual([{ kind: 'user', text: 'hi' }, { kind: 'agent', text: 'hello' }]);
    expect(snaps.filter((snap) => JSON.stringify(snap.items) === JSON.stringify([{ kind: 'user', text: 'hi' }, { kind: 'agent', text: 'hello' }]))).toHaveLength(1);
    h.stop();
  });

  it('keeps the chat readable when the computer is off and refuses a send', async () => {
    const first = new FakeLine();
    const off = new Error('off');
    const h = start([first, off, off]);
    h.fromPanel(open('far:h1:c1'));
    await until(() => first.sent.length > 0);
    first.push({ kind: 'ai-chat', chat: 'c1', request: 'r1', agent: 'claude', state: AiState.Ready, items: [{ kind: 'user', text: 'hi' }, { kind: 'agent', text: 'hello' }], modes: [], mode: null, configs: [], epoch: 'e', seq: 2 });

    first.lost();
    await until(() => h.opens.length === 2);
    h.fromPanel(send('far:h1:c1', { mid: 'm2' }));
    expect(first.sent.filter((message) => message.kind === 'ai-send')).toHaveLength(0);
    expect(h.panel).toContainEqual(expect.objectContaining({ kind: ToView.MessageRefused, of: 'ai-send', chat: 'far:h1:c1' }));

    h.fromPanel(open('far:h1:c1', 'r2'));
    expect(h.panel).toContainEqual(expect.objectContaining({ kind: ToView.AiChat, chat: 'far:h1:c1', request: 'r2', state: AiState.Idle, items: [{ kind: 'user', text: 'hi' }, { kind: 'agent', text: 'hello' }] }));
    h.stop();
  });

  it('sends rename and delete to the other computer with the id it uses there', async () => {
    const line = new FakeLine();
    const h = start([line]);
    h.fromPanel(open('far:h1:away:abcdef:c2'));
    await until(() => line.sent.length > 0);

    h.fromPanel({ kind: ToHost.AiRename, chat: 'far:h1:away:abcdef:c2', title: 'New name' });
    h.fromPanel({ kind: ToHost.AiDelete, chat: 'far:h1:c1' });

    expect(line.sent).toContainEqual({ kind: 'ai-rename', chat: 'away:abcdef:c2', title: 'New name' });
    expect(line.sent).toContainEqual({ kind: 'ai-delete', chat: 'c1' });
    h.stop();
  });

  it('shares one line between two far chats of one computer', async () => {
    const line = new FakeLine();
    const h = start([line]);
    h.fromPanel(open('far:h1:c1', 'r1'));
    h.fromPanel(open('far:h1:c2', 'r2'));

    await until(() => line.sent.filter((message) => message.kind === 'ai-open').length === 2);
    expect(h.opens).toEqual(['h1']);
    expect(line.sent.filter((message) => message.kind === 'ai-open').map((message) => message.chat)).toEqual(['c1', 'c2']);
    h.stop();
  });

  it('does not open a line without an account', async () => {
    const panel: ViewMessage[] = [];
    let wrapped: ((message: HostMessage) => unknown) | null = null;
    const base: Transport = { send: (message) => void panel.push(message), receive: (handle) => void (wrapped = handle) };
    const far = farChats(base, { base: 'https://web.test', token: async () => null, retry: [1000] });
    far.transport.receive(() => undefined);
    wrapped!({ kind: ToHost.AiOpen, chat: 'far:h1:c1', request: 'r1' });
    await until(() => panel.some((message) => message.kind === ToView.AiChat));
    expect(panel).toContainEqual(expect.objectContaining({ kind: ToView.AiChat, chat: 'far:h1:c1', request: 'r1', state: AiState.Idle }));
    far.stop();
  });
});

describe('a far chat is only for the owner', () => {
  it('refuses a far id sent from a visitor socket at the real editor server', async () => {
    const h = await real();
    h.visitor.say(open('far:h1:c1'));
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(h.opens).toEqual([]);
    expect(h.local).toEqual([]);
    expect(h.line.sent).toEqual([]);
    await h.stop();
  });

  it('refuses a far id marked by a visitor or another route', async () => {
    const h = start([]);
    h.fromPanel({ ...open('far:h1:c1'), by: { userId: 'vera', name: 'Vera' } } as unknown as HostMessage);
    h.fromPanel({ ...open('far:h1:c1'), via: 'desktop' } as unknown as HostMessage);

    expect(h.opens).toEqual([]);
    expect(h.local).toEqual([]);
    expect(h.panel.filter((message) => message.kind === ToView.MessageRefused)).toHaveLength(2);
    h.stop();
  });

  it('takes a far id from the owner at the keyboard and from the proved owner', async () => {
    const h = start([]);
    h.fromPanel(open('far:h1:c1'));
    h.fromPanel({ ...open('far:h1:c2'), via: 'phone' } as unknown as HostMessage);
    await until(() => h.lines.length === 1 && h.lines[0]!.sent.filter((message) => message.kind === 'ai-open').length === 2);

    expect(h.opens).toEqual(['h1']);
    expect(h.local).toEqual([]);
    h.stop();
  });

  it('keeps what another computer sends out of a visitor socket at the real editor server', async () => {
    const h = await real();
    h.host.say(open('far:h1:c1'));
    await until(() => h.line.sent.some((message) => message.kind === 'ai-open'));
    h.line.push({ kind: 'ai-chat', chat: 'c1', request: 'r1', agent: 'claude', state: AiState.Ready, items: [{ kind: 'user', text: 'secret' }], modes: [], mode: null, configs: [], epoch: 'e1', seq: 1 });
    h.line.push({ kind: 'ai-change', chat: 'c1', epoch: 'e1', change: { seq: 2, at: 1, remove: 0, add: [{ kind: 'agent', text: 'secret' }] } });
    h.line.push({ kind: 'ai-event', chat: 'c1', event: { kind: AgentEventKind.Notice, text: 'secret' } });
    h.line.push({ kind: 'ai-state', chat: 'c1', state: AiState.Ready });
    h.line.push({ kind: 'ai-queue', chat: 'c1', queue: [] });
    h.line.push({ kind: 'ai-image-data', chat: 'c1', hash: 'h', mimeType: 'image/png', data: 'x' });
    await until(() => h.host.heard.some((message) => message.kind === ToView.AiImageData));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(h.host.heard).toContainEqual(expect.objectContaining({ kind: ToView.AiChat, chat: 'far:h1:c1' }));
    expect(h.visitor.heard).toEqual([]);
    h.server.transport.send({ kind: ToView.AiChats, chats: [{ id: 'far:h1:c1' }], active: 'far:h1:c1' } as never);
    await until(() => h.host.heard.some((message) => message.kind === ToView.AiChats));
    expect(JSON.stringify(h.visitor.heard)).not.toContain('far:h1:c1');
    await h.stop();
  });
});

describe('a far message that lost its answer', () => {
  it('sends again with the same mid and cid when the line returns, then refuses after two minutes', async () => {
    const timers: { ms: number; stop: boolean; run: () => void }[] = [];
    const later = (ms: number, run: () => void) => {
      const timer = { ms, stop: false, run };
      timers.push(timer);

      return () => void (timer.stop = true);
    };
    const first = new FakeLine();
    const second = new FakeLine();
    const h = start([first, second], { later });
    h.fromPanel(open('far:h1:c1'));
    await until(() => first.sent.some((message) => message.kind === 'ai-open'));
    h.fromPanel(send('far:h1:c1'));
    expect(first.sent.filter((message) => message.kind === 'ai-send')).toHaveLength(1);
    first.lost();
    await until(() => timers.some((timer) => timer.ms === 10 && !timer.stop));
    timers.find((timer) => timer.ms === 10 && !timer.stop)!.run();
    await until(() => second.sent.some((message) => message.kind === 'ai-send'));
    expect(second.sent.filter((message) => message.kind === 'ai-send')).toEqual([expect.objectContaining({ chat: 'c1', mid: 'm1', cid: 'm1' })]);
    expect(h.panel.some((message) => message.kind === ToView.MessageRefused)).toBe(false);

    timers.find((timer) => timer.ms === 120_000 && !timer.stop)!.run();
    expect(h.panel).toContainEqual(expect.objectContaining({ kind: ToView.MessageRefused, of: 'ai-send', chat: 'far:h1:c1', cid: 'm1' }));
    h.stop();
  });

  it('sends again after each drop until the acknowledgement, and one message arrives', async () => {
    const clock = new FakeClock();
    const first = new FakeLine();
    const second = new FakeLine();
    const third = new FakeLine();
    const arrived: Message[] = [];
    const seen = new Set<string>();
    const receive = (line: FakeLine) => {
      const say = line.say.bind(line);
      line.say = (message) => {
        say(message);
        if (message.kind !== 'ai-send') {
          return;
        }
        const id = String(message.mid);
        if (seen.has(id)) {
          return;
        }
        seen.add(id);
        arrived.push(message);
      };
    };
    [first, second, third].forEach(receive);
    const h = start([first, second, third], { now: clock.now, later: clock.later });
    h.fromPanel(open('far:h1:c1'));
    await until(() => first.sent.some((message) => message.kind === 'ai-open'));
    h.fromPanel(send('far:h1:c1'));
    expect(first.sent.filter((message) => message.kind === 'ai-send')).toHaveLength(1);

    first.lost();
    await new Promise((resolve) => setTimeout(resolve));
    clock.advance(10);
    await until(() => second.sent.filter((message) => message.kind === 'ai-send').length === 1);

    second.lost();
    await new Promise((resolve) => setTimeout(resolve));
    clock.advance(10);
    await until(() => third.sent.filter((message) => message.kind === 'ai-send').length === 1);

    const sends = [first, second, third].flatMap((line) => line.sent.filter((message) => message.kind === 'ai-send'));
    expect(sends.map((message) => [message.mid, message.cid])).toEqual([
      ['m1', 'm1'],
      ['m1', 'm1'],
      ['m1', 'm1']
    ]);
    expect(arrived).toHaveLength(1);
    expect(seen.size).toBe(1);
    third.push({ kind: 'phone-ack', cid: 'm1' });
    expect(h.panel).toContainEqual(expect.objectContaining({ kind: 'phone-ack', chat: 'far:h1:c1', cid: 'm1' }));
    h.stop();
  });

  it('does not send again a chat that was left before the line came back', async () => {
    const first = new FakeLine();
    const h = start([first]);
    h.fromPanel(open('far:h1:c1'));
    await until(() => first.sent.some((message) => message.kind === 'ai-open'));
    h.fromPanel(send('far:h1:c1'));
    h.fromPanel({ kind: ToHost.AiRelease, chat: 'far:h1:c1' });

    expect(h.panel).toContainEqual(expect.objectContaining({ kind: ToView.MessageRefused, of: 'ai-send', chat: 'far:h1:c1', cid: 'm1' }));
    expect(first.closed).toBe(true);
    h.stop();
  });
});

describe('leaving a far chat', () => {
  it('tells the other computer and closes the line when none is shown', async () => {
    const line = new FakeLine();
    const h = start([line]);
    h.fromPanel(open('far:h1:c1'));
    await until(() => line.sent.some((message) => message.kind === 'ai-open'));
    h.fromPanel({ kind: ToHost.AiRelease, chat: 'far:h1:c1' });

    expect(line.sent).toContainEqual({ kind: 'ai-release', chat: 'c1' });
    expect(line.closed).toBe(true);
    h.stop();
  });

  it('keeps the line while another far chat of that computer is shown', async () => {
    const line = new FakeLine();
    const h = start([line]);
    h.fromPanel(open('far:h1:c1'));
    h.fromPanel(open('far:h1:c2', 'r2'));
    await until(() => line.sent.filter((message) => message.kind === 'ai-open').length === 2);
    h.fromPanel({ kind: ToHost.AiRelease, chat: 'far:h1:c1' });

    expect(line.sent).toContainEqual({ kind: 'ai-release', chat: 'c1' });
    expect(line.closed).toBe(false);
    h.stop();
  });
});

describe('an unsupported far message', () => {
  it('is refused and never reaches the local engine', async () => {
    const h = start([]);
    h.fromPanel({ kind: ToHost.AiArchive, chat: 'far:h1:c1', archived: true } as unknown as HostMessage);
    h.fromPanel({ kind: 'made-up', chat: 'far:h1:c1' } as unknown as HostMessage);
    h.fromPanel({ kind: ToHost.AiOpen, chat: 'far:broken' } as unknown as HostMessage);

    expect(h.local).toEqual([]);
    expect(h.opens).toEqual([]);
    expect(h.panel.filter((message) => message.kind === ToView.MessageRefused)).toHaveLength(3);
    h.stop();
  });
});
