import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ChatPlace, readAddress, writeAddress } from '../../../../packages/chat-address/src';
import type { SealableSocket } from '../../../../packages/share-protocol/src/sealed-socket';
import { LinkFailure, openComputerLine, startChatOn, type LinkDeps, type StartAsk } from './computer-link';

type Wire = { kind: string; [field: string]: unknown };

const PROJECT = '0123456789abcdef';
const folders: string[] = [];

afterEach(() => folders.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const otherComputer = (answers: Partial<Record<string, (message: Wire) => Wire | Wire[] | null>> = {}) => {
  const heard: Wire[] = [];
  const opened: string[] = [];
  const sockets: { emit: (type: string, data?: string) => void }[] = [];
  const replies: Record<string, (message: Wire) => Wire | Wire[] | null> = {
    'owner-enroll': () => [{ kind: 'owner-enrolled', deviceId: 'dev-1' }, { kind: 'owner-ready' }],
    'owner-hello': () => ({ kind: 'owner-challenge', challenge: 'abc' }),
    'owner-proof': () => ({ kind: 'owner-ready' }),
    'ai-list': () => ({ kind: 'ai-agents', agents: [{ id: 'feega', installed: true }, { id: 'codex', installed: true }, { id: 'claude', installed: false }] }),
    'ai-start': (message) => ({ kind: 'ai-chat', request: message.request, chat: 'chat-9' }),
    'ai-send': (message) => ({ kind: 'phone-ack', cid: message.cid }),
    ...(answers as Record<string, (message: Wire) => Wire | Wire[] | null>)
  };
  const open: LinkDeps['open'] = (url) => {
    const handlers: Record<string, ((event: { data?: string }) => void)[]> = {};
    const emit = (type: string, data?: string) => (handlers[type] ?? []).forEach((handle) => handle({ data }));
    const socket: SealableSocket = {
      readyState: 1,
      addEventListener: (type, handler) => void (handlers[type] ??= []).push(handler),
      send: (text) => {
        const message = JSON.parse(text) as Wire;
        heard.push(message);
        [replies[message.kind]?.(message) ?? []].flat().forEach((reply) => queueMicrotask(() => emit('message', JSON.stringify(reply))));
      },
      close: () => emit('close')
    };
    opened.push(url);
    sockets.push({ emit });
    queueMicrotask(() => emit('open'));

    return socket;
  };

  return { heard, opened, sockets, open };
};

const server = (grant: string | null = 'grant') =>
  (async (url: string | URL) => {
    if (String(url).endsWith('/attach')) {
      return new Response(JSON.stringify({ url: 'https://abcdefghij.sessions.test/__feega/auth?token=t#hk=key', ownerGrant: grant }), { status: 200 });
    }

    return new Response(null, { status: 302, headers: { 'set-cookie': 'feega_visit=1; Path=/' } });
  }) as typeof fetch;

const deps = (computer: ReturnType<typeof otherComputer>, over: Partial<LinkDeps> = {}): LinkDeps => {
  const dir = mkdtempSync(join(tmpdir(), 'feega-link-'));
  folders.push(dir);

  return { base: 'https://web.test', token: async () => 'bearer', name: 'Laptop', keys: join(dir, 'links.json'), fetch: server(), open: computer.open, waitMs: 200, ...over };
};

const ask = (over: Partial<StartAsk> = {}): StartAsk => ({ computer: 'h1', project: PROJECT, text: 'fix it', images: [], agent: 'claude', ...over });

describe('starting a chat on another computer', () => {
  it('proves itself as a device of the owner, starts the chat there and says where it is', async () => {
    const there = otherComputer();

    const started = await startChatOn(ask(), deps(there));

    const address = { place: ChatPlace.Computer, computer: 'h1', project: PROJECT, chat: 'chat-9' } as const;
    expect(started).toEqual({ ok: true, chat: 'chat-9', address });
    expect(readAddress(writeAddress(address))).toEqual(address);
    expect(there.opened).toEqual([`wss://abcdefghij.sessions.test/feega-host?project=${PROJECT}&device=1`]);
    expect(there.heard.map((message) => message.kind)).toEqual(['owner-enroll', 'ai-list', 'ai-start', 'ai-send']);
    expect(there.heard[3]).toMatchObject({ chat: 'chat-9', text: 'fix it', images: [] });
  });

  it('runs its own agent of that computer, never the one of Feega', async () => {
    const there = otherComputer();

    await startChatOn(ask(), deps(there));

    expect(there.heard[2]).toMatchObject({ agent: 'codex' });
  });

  it('asks for a free folder when no project is chosen', async () => {
    const there = otherComputer();

    await startChatOn(ask({ project: null }), deps(there));

    expect(there.opened).toEqual(['wss://abcdefghij.sessions.test/feega-host?device=1']);
    expect(there.heard[2]).toMatchObject({ project: '~none' });
  });

  it('proves the key it enrolled the next time, kept private', async () => {
    const there = otherComputer();
    const same = deps(there);
    await startChatOn(ask(), same);

    await startChatOn(ask(), same);

    expect(there.heard.map((message) => message.kind)).toContain('owner-proof');
    expect(statSync(same.keys).mode & 0o777).toBe(0o600);
    expect(JSON.parse(readFileSync(same.keys, 'utf8')).devices).toEqual({ h1: 'dev-1' });
  });

  it('introduces itself again when that computer no longer knows it', async () => {
    const before = otherComputer();
    const same = deps(before);
    await startChatOn(ask(), same);
    const wiped = otherComputer({ 'owner-hello': () => ({ kind: 'owner-refused', reason: 'device-required' }) });

    const started = await startChatOn(ask(), { ...same, open: wiped.open });

    expect(started).toMatchObject({ ok: true });
    expect(wiped.heard.map((message) => message.kind).slice(0, 2)).toEqual(['owner-hello', 'owner-enroll']);
  });

  it('refuses an account that does not own that computer', async () => {
    const there = otherComputer();

    const started = await startChatOn(ask(), deps(there, { fetch: server(null) }));

    expect(started).toEqual({ ok: false, failure: LinkFailure.Refused });
    expect(there.opened).toEqual([]);
  });

  it.each([
    ['owner-enroll', { kind: 'owner-refused', reason: 'device-required' }, LinkFailure.Refused],
    ['ai-list', { kind: 'ai-agents', agents: [{ id: 'feega', installed: true }] }, LinkFailure.NoAgent],
    ['ai-start', { kind: 'nothing' }, LinkFailure.Unreachable],
    ['ai-send', { kind: 'message-refused', of: 'ai-send' }, LinkFailure.Refused]
  ])('says what stopped it at %s', async (at, reply, failure) => {
    const there = otherComputer({ [at]: () => reply });

    expect(await startChatOn(ask(), deps(there))).toEqual({ ok: false, failure });
  });

  it('sends nothing when the message is too big for the way there', async () => {
    const there = otherComputer();

    const started = await startChatOn(ask({ images: [{ mimeType: 'image/png', data: 'x'.repeat(900_000) }] }), deps(there));

    expect(started).toEqual({ ok: false, failure: LinkFailure.TooBig });
    expect(there.opened).toEqual([]);
  });
});

describe('a line that stays open', () => {
  it('hears everything pushed while next still takes what it asks, until the ear leaves', async () => {
    const there = otherComputer();
    const line = await openComputerLine('h1', PROJECT, deps(there));
    const heard: { kind?: string; [field: string]: unknown }[] = [];
    const stop = line.heard((message) => heard.push(message));

    there.sockets[0].emit('message', JSON.stringify({ kind: 'ai-chats', chats: [{ id: 'c1' }] }));
    there.sockets[0].emit('message', JSON.stringify({ kind: 'ai-event', chat: 'c1' }));
    expect(heard.map((message) => message.kind)).toEqual(['ai-chats', 'ai-event']);

    stop();
    there.sockets[0].emit('message', JSON.stringify({ kind: 'ai-state' }));
    expect(heard).toHaveLength(2);

    const reply = line.next((message) => message.kind === 'ai-agents');
    line.say({ kind: 'ai-list' });
    expect(await reply).toMatchObject({ kind: 'ai-agents' });
    line.close();
  });

  it('resolves ended when the computer closes the line', async () => {
    const there = otherComputer();
    const line = await openComputerLine('h1', PROJECT, deps(there));
    let ended = false;
    void line.ended.then(() => (ended = true));

    there.sockets[0].emit('close');
    await line.ended;

    expect(ended).toBe(true);
  });

  it('resolves ended when this side closes the line', async () => {
    const there = otherComputer();
    const line = await openComputerLine('h1', PROJECT, deps(there));
    let ended = false;
    void line.ended.then(() => (ended = true));

    line.close();
    await line.ended;

    expect(ended).toBe(true);
  });
});
