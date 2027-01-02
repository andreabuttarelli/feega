import { describe, expect, it } from 'vitest';
import { AiState, ToHost, ToView, type HostMessage, type ViewMessage } from '../../messages';
import { AgentEventKind } from '../ai/agent-session';
import type { Transport } from '../platform';
import type { ComputerLine } from './computer-link';
import { farChats, type FarDeps } from './far-chats';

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
