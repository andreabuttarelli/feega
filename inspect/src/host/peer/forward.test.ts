import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { editorServer } from '../editor-server';
import { elsewhere, projectKey } from '../phone/elsewhere';
import type { AwayPhone } from './away-lines';
import type { ReachAt } from './desk-lines';

const SECRET = 'a'.repeat(64);
const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), 'feega-forward-')));
const project = (name: string) => {
  const dir = join(tmp(), name);
  mkdirSync(join(dir, '.feega/chats'), { recursive: true });
  writeFileSync(join(dir, '.feega/chats/index.json'), JSON.stringify({ c1: { id: 'c1', agent: 'claude', slug: null, title: 'Header', createdAt: 1, updatedAt: 2 } }));
  writeFileSync(join(dir, '.feega/chats/c1.jsonl'), '');

  return dir;
};

const closers: (() => Promise<unknown>)[] = [];
const until = async (check: () => boolean) => {
  for (let tries = 0; !check(); tries += 1) {
    if (tries > 200) {
      throw new Error('never happened');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

let here: string;
let there: string;
let listed: string[];
let paired: boolean;
let heard: any[];
let peers: number[];
let answered: string;
let known: string[];
let running: Awaited<ReturnType<typeof editorServer>>;

beforeEach(async () => {
  here = project('here');
  there = project('there');
  listed = [here, there];
  paired = true;
  heard = [];
  peers = [];
  answered = SECRET;
  known = ['c1'];
  running = await editorServer(tmp(), 0, undefined, null, { read: () => null, write: () => undefined }, undefined, undefined, undefined, { secret: () => SECRET, peers: (count) => void peers.push(count) });
  running.transport.receive((message) => {
    heard.push(message);
    message.kind === 'ai-list' && running.transport.send({ kind: 'ai-chats', chats: known.map((id) => ({ id })) } as never);
  });
  closers.push(running.close);
});

afterEach(async () => {
  await Promise.all(closers.splice(0).map((close) => close()));
});

const seats: AwayPhone[] = [];

const seat = () => {
  const got: any[] = [];
  const phone = { id: 'phone-1', paired: () => paired, hear: (text: string) => void got.push(JSON.parse(text)), tell: (message: object) => void got.push(message) };

  seats.push(phone);

  return { got, phone };
};

const lane = () => {
  const asked: string[] = [];
  const reach = async (key: string): Promise<ReachAt> => (asked.push(key), { key, url: running.url, secret: answered });
  const away = elsewhere({ projects: () => listed, current: here, images: () => tmp(), reach: { present: () => true, reach } });
  closers.push(async () => seats.forEach((phone) => away.gone(phone)));

  return { away, asked };
};

const chat = () => `away:${projectKey(there)}:c1`;
const send = { kind: 'ai-send', text: 'hi', context: null, images: [], mid: 'm1', cid: 'x1' };
const kinds = (got: any[]) => got.map((message) => message.kind);

describe('writing in a chat of another project', () => {
  it('marks the rows writable only when the desktop app is there', () => {
    const list = JSON.stringify({ kind: 'ai-chats', chats: [] });
    const without = elsewhere({ projects: () => listed, current: here, images: () => tmp() });

    expect(JSON.parse(without.hears(list)!).chats[0].reachable).toBeUndefined();
    expect(JSON.parse(lane().away.hears(list)!).chats[0].reachable).toBe(true);
  });

  it('shows waiting, delivers, acknowledges and streams back under the same chat', async () => {
    const { got, phone } = seat();
    const { away, asked } = lane();

    expect(away.says({ ...send, chat: chat() }, phone)).toBe(true);
    expect(got).toMatchObject([{ kind: 'ai-state', chat: chat(), state: 'busy', opening: true }]);

    await until(() => kinds(got).includes('phone-ack'));
    expect(asked).toEqual([projectKey(there)]);
    expect(heard).toEqual([{ kind: 'ai-list', via: 'phone' }, { kind: 'ai-send', text: 'hi', context: null, images: [], chat: 'c1', mid: 'm1', via: 'phone' }, { kind: 'ai-open', chat: 'c1', via: 'phone' }]);

    running.transport.send({ kind: 'ai-event', chat: 'other', event: { kind: 'text', text: 'not asked for' } } as never);
    running.transport.send({ kind: 'ai-event', chat: 'c1', event: { kind: 'text', text: 'hello' } } as never);
    await until(() => kinds(got).includes('ai-event'));
    expect(got.filter((message) => message.kind === 'ai-event')).toMatchObject([{ chat: chat(), event: { text: 'hello' } }]);
  });

  it('keeps the message on the phone when the other project refuses the secret', async () => {
    answered = 'b'.repeat(64);
    const { got, phone } = seat();
    lane().away.says({ ...send, chat: chat() }, phone);

    await until(() => kinds(got).includes('message-refused'));
    expect(got.find((message) => message.kind === 'message-refused').cid).toBeUndefined();
    expect(kinds(got)).not.toContain('phone-ack');
    expect(heard).toEqual([]);
  });

  it('keeps a message for a chat the other project no longer holds', async () => {
    known = [];
    const { got, phone } = seat();
    lane().away.says({ ...send, chat: chat() }, phone);

    await until(() => kinds(got).includes('message-refused'));
    expect(kinds(got)).not.toContain('phone-ack');
    expect(heard.map((message) => message.kind)).toEqual(['ai-list']);
  });

  it('carries nothing for a phone that is no longer paired', async () => {
    const { got, phone } = seat();
    const { away } = lane();
    away.says({ ...send, chat: chat() }, phone);
    await until(() => kinds(got).includes('phone-ack'));

    paired = false;
    running.transport.send({ kind: 'ai-event', chat: 'c1', event: { kind: 'text', text: 'private' } } as never);
    await until(() => peers.at(-1) === 0);
    away.says({ ...send, chat: chat(), mid: 'm2', cid: 'x2' }, phone);
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(JSON.stringify(got)).not.toContain('private');
    expect(heard.filter((message) => message.kind === 'ai-send')).toHaveLength(1);
  });

  it('closes as soon as the project leaves the recents', async () => {
    const { got, phone } = seat();
    const { away } = lane();
    away.says({ ...send, chat: chat() }, phone);
    await until(() => kinds(got).includes('phone-ack'));

    listed = [here];
    running.transport.send({ kind: 'ai-event', chat: 'c1', event: { kind: 'text', text: 'gone' } } as never);
    await until(() => peers.at(-1) === 0);

    expect(JSON.stringify(got)).not.toContain('gone');
  });

  it('closes when the phone goes', async () => {
    const { got, phone } = seat();
    const { away } = lane();
    away.says({ ...send, chat: chat() }, phone);
    await until(() => kinds(got).includes('phone-ack'));

    away.gone(phone);

    await until(() => peers.at(-1) === 0);
  });

  it('gives a repeat after a reconnect the same mid, so it is taken once', async () => {
    const first = seat();
    const { away } = lane();
    away.says({ ...send, mid: undefined, chat: chat() }, first.phone);
    await until(() => kinds(first.got).includes('phone-ack'));
    away.gone(first.phone);
    const second = seat();
    away.says({ ...send, mid: undefined, chat: chat() }, second.phone);
    await until(() => kinds(second.got).includes('phone-ack'));

    expect(heard.filter((message) => message.kind === 'ai-send').map((message) => message.mid)).toEqual(['x1', 'x1']);
  });
});
