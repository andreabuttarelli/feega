import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HostTransport, type HostLink, type Mirrors } from '../../../../mobile/src/transport/host';
import { applyEvent } from '../../../../mobile/src/state/thread';
import { EventKind, type Item as PhoneItem } from '../../../../mobile/src/transport/types';
import { ToHost, ToView, type ViewMessage } from '../../messages';
import { ai, aiHeard, aiResync, aiSaid } from '../../webview/ai-state.svelte';
import { panelSend } from '../ask-first/panel';
import { phoneHears, phoneSays } from '../phone/phone-standing';
import { Policy } from './permission-policy';
import { AcpId } from './acp-agents';
import { openAcpAgent } from './acp-session';
import { aiChat, type ChatRecord } from './ai-chat';
import { imageStore } from './image-store';
import type { OpenAgent } from './agent-session';

const FAKE = fileURLToPath(new URL('./fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 8000;

type Wire = { kind: string; [key: string]: any };

const until = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
};

const root = mkdtempSync(join(tmpdir(), 'ai-chat-live-'));

function host(saved: ChatRecord[] = []) {
  const faults = { start: false, changes: 0 };
  const phones = new Set<(message: Wire) => void>();
  let stored = saved;
  let ids = saved.length;
  let clock = 1000 + saved.length * 100;
  const open: OpenAgent = (_launch, deps) => (faults.start ? Promise.reject(new Error('not connected')) : openAcpAgent({ command: process.execPath, args: [FAKE] }, deps));
  const chat = aiChat({
    root: () => root,
    env: () => ({ path: ['/bin'], home: '/h', exists: (p) => p === '/bin/opencode', appName: '', extensions: [], feega: false }),
    open,
    confirm: async () => true,
    where: () => '',
    view: () => null,
    adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: '', args: [], env: {} }), runtime: () => ({ kind: 'private' }) },
    post: (message: ViewMessage) => {
      const text = JSON.stringify(message);
      const lost = message.kind === ToView.AiChange && faults.changes > 0;
      lost ? faults.changes-- : aiHeard(JSON.parse(text));
      const forPhone = phoneHears(text);
      forPhone && phones.forEach((hear) => hear(JSON.parse(forPhone)));
    },
    write: async () => undefined,
    record: async () => undefined,
    policy: { get: () => Policy.Ask, set: () => undefined },
    store: { load: () => stored, save: (records) => void (stored = records) },
    now: () => ++clock,
    newId: () => `chat-${++ids}`,
    created: () => undefined,
    configured: () => undefined,
    alerts: { raise: async () => undefined, clear: () => undefined },
    images: imageStore({ dir: join(root, 'images'), maxBytes: 1_000_000 }),
    mcp: () => [],
    agents: async () => [],
    idleMs: 60_000
  });

  const panel = panelSend({ asks: { heard: async () => ({ kind: 'pass' }) } as never, ai: chat, roleOf: async () => null, authored: () => undefined });

  const heard: Record<string, (m: Wire) => unknown> = {
    'ai-send': (m) => panel(m as never),
    'ai-open': (m) => chat.open(m.chat, m.request, m.have),
    'ai-answer': (m) => chat.answer(m.id, m.optionId, m.chat),
    'ai-list': () => chat.list()
  };

  const link = (): HostLink & { drop: () => void } => {
    const handlers = new Set<(message: Wire) => void>();
    let up = true;
    const hear = (message: Wire) => up && handlers.forEach((handle) => handle(message));
    phones.add(hear);

    return {
      send: (message) => {
        const vetted = up && phoneSays(message);
        vetted && heard[String(vetted.kind)]?.(vetted as Wire);
      },
      listen: (handle) => (handlers.add(handle), () => void handlers.delete(handle)),
      closed: () => () => undefined,
      drop: () => ((up = false), phones.delete(hear))
    };
  };

  const resyncs: Wire[] = [];
  aiResync((m) => (resyncs.push(m as Wire), void heard['ai-open']!(m as Wire)));

  const desktopSays = async (text: string) => {
    const mid = `desk-${++clock}`;
    ai.state !== 'busy' && aiSaid(text, null, ai, mid);
    await panel({ kind: ToHost.AiSend, text, context: null, images: [], chat: ai.chat!, mid });
  };

  return { chat, link, desktopSays, faults, resyncs, saved: () => stored };
}

async function phone(at: ReturnType<typeof host>, chat: string, mirrors: Mirrors) {
  const link = at.link();
  const transport = new HostTransport(link, undefined, null, mirrors);
  let items: PhoneItem[] = [];
  transport.watch(chat, (event) => (items = applyEvent(items, event)));
  const history = await transport.history(chat);
  items = history;
  let sent = 0;

  return {
    items: () => items,
    drop: link.drop,
    answer: (id: string, option: string) => ((items = applyEvent(items, { kind: EventKind.Answered, id })), transport.answer(chat, id, option)),
    says: (text: string) => {
      const mid = `phone-mid-${++sent}-${text.length}`;
      items = applyEvent(items, { kind: EventKind.Said, text, mid });

      return transport.send(chat, text, { context: null, files: [], mid });
    }
  };
}

const shape = (items: readonly any[]) => items.map((item) => [item.kind, item.text ?? item.tool?.title ?? item.title ?? item.tool?.id ?? '']);
const count = (items: readonly any[], text: string) => items.filter((item) => item.kind === 'user' && item.text === text).length;
const asking = (items: readonly any[]) => items.find((item) => item.kind === 'permission');
const replies = (items: readonly any[]) => items.filter((item) => item.kind === 'agent').map((item) => item.text);
const idle = () => ai.state === 'ready';

describe('one chat on a computer and a phone', () => {
  it('stays identical through sends, answers, a drop mid reply, another chat and a host restart', async () => {
    const first = host();
    const id = (await first.chat.start(AcpId.OpenCode))!;
    const mirrors: Mirrors = new Map();
    let mobile = await phone(first, id, mirrors);

    await first.desktopSays('hello');
    await until(idle);
    expect(count(mobile.items(), 'hello')).toBe(1);
    expect(shape(mobile.items())).toEqual(shape(ai.items));

    void mobile.says('exec one');
    await until(() => asking(ai.items) !== undefined && asking(mobile.items()) !== undefined);
    expect(count(ai.items, 'exec one')).toBe(1);
    expect(count(mobile.items(), 'exec one')).toBe(1);
    first.chat.answer(asking(ai.items).id, 'allow', id);
    await until(() => asking(mobile.items()) === undefined);
    await until(idle);

    void first.desktopSays('exec two');
    await until(() => asking(mobile.items()) !== undefined);
    await mobile.answer(asking(mobile.items()).id, 'reject');
    expect(asking(ai.items)).toBeUndefined();
    await until(idle);

    void first.desktopSays('stream 4');
    await until(() => replies(mobile.items()).length === 3);
    mobile.drop();
    await new Promise((resolve) => setTimeout(resolve, 120));
    mobile = await phone(first, id, mirrors);
    expect(shape(mobile.items())).toEqual(shape(ai.items));
    await until(idle);
    expect(shape(mobile.items())).toEqual(shape(ai.items));

    const other = (await first.chat.start(AcpId.OpenCode, null, undefined, 'phone-99'))!;
    await phone(first, other, mirrors);
    first.chat.list();
    expect(first.chat.activeChat()).toBe(id);
    expect(ai.chat).toBe(id);
    first.chat.close();

    const second = host(first.saved());
    second.chat.list();
    second.chat.open(id);
    const again = await phone(second, id, mirrors);
    expect(shape(again.items())).toEqual(shape(ai.items));
    await second.desktopSays('hello');
    await until(idle);
    expect(shape(again.items())).toEqual(shape(ai.items));
    expect(count(again.items(), 'hello')).toBe(2);
    second.chat.close();
  }, 40_000);

  it('gives what follows a number it still holds, and everything after a restart or a rebuild', async () => {
    const first = host();
    const id = (await first.chat.start(AcpId.OpenCode))!;
    await first.chat.send('hello', null, [], id);
    const heard: Wire[] = [];
    const link = first.link();
    link.listen((message) => message.kind === 'ai-chat' && heard.push(message));
    link.send({ kind: 'ai-open', chat: id, request: 'phone-1' });
    const { epoch, seq } = heard.at(-1)!;

    link.send({ kind: 'ai-open', chat: id, request: 'phone-2', have: { epoch, seq: seq - 1 } });
    expect(heard.at(-1)).toMatchObject({ items: [], changes: [{ seq }] });
    first.chat.close();

    const rebuilt = host(JSON.parse(JSON.stringify(first.saved())));
    rebuilt.chat.list();
    const after = rebuilt.link();
    after.listen((message) => message.kind === 'ai-chat' && heard.push(message));
    after.send({ kind: 'ai-open', chat: id, request: 'phone-3', have: { epoch, seq } });

    expect(heard.at(-1)!.changes).toBeUndefined();
    expect(heard.at(-1)!.epoch).not.toBe(epoch);
    expect(shape(heard.at(-1)!.items)).toEqual(shape(first.saved()[0]!.items));
    rebuilt.chat.close();
  });

  it('keeps a new phone working with a computer that numbers nothing', async () => {
    const handlers = new Set<(message: Wire) => void>();
    const link: HostLink = { send: () => undefined, listen: (handle) => (handlers.add(handle), () => void handlers.delete(handle)), closed: () => () => undefined };
    let items: PhoneItem[] = [];
    new HostTransport(link).watch('c', (event) => (items = applyEvent(items, event)));
    items = applyEvent(items, { kind: EventKind.Said, text: 'hi', mid: 'm' });

    handlers.forEach((hear) => hear({ kind: 'ai-chat', chat: 'c', state: 'busy', items: [{ kind: 'user', text: 'hi' }] }));
    handlers.forEach((hear) => hear({ kind: 'ai-event', chat: 'c', event: { kind: 'text', text: 'yo' } }));

    expect(shape(items)).toEqual([['user', 'hi'], ['agent', 'yo']]);
  });

  it('never creates a second message when the same one is sent again', async () => {
    const one = host();
    const id = (await one.chat.start(AcpId.OpenCode))!;
    const send = () => one.chat.send('hello', null, [], id, { mids: ['same'] });

    await Promise.all([send(), send()]);
    await send();

    expect(count(one.chat.transcripts.of(id)!.items, 'hello')).toBe(1);
    one.chat.close();
  });

  it('takes a repeat from another computer with the same mid once', async () => {
    const one = host();
    const id = (await one.chat.start(AcpId.OpenCode))!;
    const line = one.link();
    const repeat = () => line.send({ kind: 'ai-send', chat: id, text: 'again', context: null, images: [], mid: 'same' });
    repeat();
    await until(() => count(one.chat.transcripts.of(id)!.items, 'again') === 1);
    repeat();
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(count(one.chat.transcripts.of(id)!.items, 'again')).toBe(1);
    one.chat.close();
  });

  it('asks for the chat again, once, when the computer misses a number', async () => {
    const at = host();
    const id = (await at.chat.start(AcpId.OpenCode))!;
    const mobile = await phone(at, id, new Map());
    await mobile.says('one');
    await until(() => idle() && replies(ai.items).length === 1);
    void mobile.says('stream 4');
    await until(() => replies(ai.items).length === 2);
    at.faults.changes = 1;
    await until(() => at.faults.changes === 0);
    await until(idle);
    await mobile.says('two');
    await until(() => idle() && ai.items.some((item) => item.kind === 'user' && item.text === 'two'));
    expect(shape(ai.items)).toEqual(shape(mobile.items()));
    expect(at.resyncs).toHaveLength(1);
    expect(at.chat.activeChat()).toBe(id);
    at.chat.close();
  }, 20_000);

  it('takes the same message again when the first try never got in', async () => {
    const first = host();
    const id = (await first.chat.start(AcpId.OpenCode))!;
    await first.chat.send('hello', null, [], id);
    first.chat.close();

    const at = host(first.saved());
    at.chat.list();
    at.chat.open(id);
    at.faults.start = true;
    const by = { mids: ['retried'] };
    expect(await at.chat.send('again', null, [], id, by)).toHaveProperty('error');
    at.faults.start = false;
    await at.chat.send('again', null, [], id, by);
    await at.chat.send('again', null, [], id, by);
    await until(idle);
    expect(count(ai.items, 'again')).toBe(1);
    at.chat.close();
  }, 20_000);
});
