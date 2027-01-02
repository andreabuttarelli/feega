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
const project = (name: string, root = tmp()) => {
  const dir = join(root, name);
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
let onDisk: string[];
let home: string | null;
let addressed: boolean;
let running: Awaited<ReturnType<typeof editorServer>>;
let saves: boolean;
let open: boolean;

const startProject = async () => {
  const server = await editorServer(tmp(), 0, undefined, null, { read: () => null, write: () => undefined }, undefined, undefined, undefined, { secret: () => SECRET, peers: (count) => void peers.push(count), kept: () => saves });
  server.transport.receive((message) => {
    heard.push(message);
    message.kind === 'ai-list' && server.transport.send({ kind: 'ai-chats', chats: known.map((id) => ({ id })) } as never);
    if (message.kind === 'ai-open' && 'request' in message) {
      const found = known.includes(String(message.chat)) || onDisk.includes(String(message.chat));
      found && known.push(String(message.chat));
      server.transport.send({ kind: 'ai-chat', request: message.request, chat: found ? message.chat : null, items: [] } as never);
    }
  });
  closers.push(server.close);

  return server;
};

beforeEach(async () => {
  here = project('here');
  there = project('there');
  listed = [here, there];
  paired = true;
  heard = [];
  peers = [];
  answered = SECRET;
  known = ['c1'];
  onDisk = [];
  home = null;
  addressed = true;
  saves = true;
  open = true;
  running = await startProject();
});

afterEach(async () => {
  await Promise.all(closers.splice(0).map((close) => close()));
});

const seats: AwayPhone[] = [];

const seat = () => {
  const got: any[] = [];
  const phone = { id: 'phone-1', paired: () => paired, hear: (text: string) => void got.push(JSON.parse(text)), tell: (message: object) => void got.push(message), relist: () => undefined };

  seats.push(phone);

  return { got, phone };
};

const lane = () => {
  const asked: string[] = [];
  const reach = async (key: string): Promise<ReachAt | null> => (asked.push(key), open ? { key, url: addressed ? running.url : null, secret: answered } : null);
  const away = elsewhere({ projects: () => listed, current: here, images: () => tmp(), reach: { present: () => open, reach }, retry: [50], home });
  closers.push(async () => seats.forEach((phone) => away.gone(phone)));

  return { away, asked };
};

const chat = () => `away:${projectKey(there)}:c1`;
const send = { kind: 'ai-send', text: 'hi', context: null, images: [], mid: 'm1', cid: 'x1' };
const kinds = (got: any[]) => got.map((message) => message.kind);

describe('writing in a chat of another project', () => {
  it('marks the rows writable only when the desktop app is there', () => {
    writeFileSync(join(here, '.feega/chats/index.json'), '{}');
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

  const held = (got: any[]) => got.filter((message) => message.kind === 'phone-held');
  const sends = () => heard.filter((message) => message.kind === 'ai-send');
  const lost = (got: any[]) => got.filter((message) => message.kind === 'message-refused' && message.cid);
  const pause = () => new Promise((resolve) => setTimeout(resolve, 200));

  it('keeps the message and tries again by itself when the project refuses the secret', async () => {
    answered = 'b'.repeat(64);
    const { got, phone } = seat();
    lane().away.says({ ...send, chat: chat() }, phone);

    await until(() => held(got).length > 0);
    expect(held(got)[0]).toEqual({ kind: 'phone-held', cid: 'x1', chat: chat() });
    expect(kinds(got)).not.toContain('phone-ack');
    expect(lost(got)).toEqual([]);
    expect(sends()).toEqual([]);

    answered = SECRET;
    await until(() => kinds(got).includes('phone-ack'));
    expect(sends()).toHaveLength(1);
  });

  it('tries again when the project could not be opened at first', async () => {
    known = [];
    const { got, phone } = seat();
    lane().away.says({ ...send, chat: chat() }, phone);
    await until(() => held(got).length > 0);
    expect(sends()).toEqual([]);

    known = ['c1'];
    await until(() => kinds(got).includes('phone-ack'));
    expect(sends()).toHaveLength(1);
  });

  it('delivers once the desktop app appears, with no new connection', async () => {
    open = false;
    const { got, phone } = seat();
    lane().away.says({ ...send, chat: chat() }, phone);
    await until(() => held(got).length > 0);

    open = true;
    await until(() => kinds(got).includes('phone-ack'));
    expect(sends()).toHaveLength(1);
  });

  it('acknowledges only what the other project saved, and sends it again if that project dies first', async () => {
    saves = false;
    const { got, phone } = seat();
    lane().away.says({ ...send, chat: chat() }, phone);
    await until(() => sends().length === 1);
    await pause();
    expect(kinds(got)).not.toContain('phone-ack');

    const dead = running;
    open = false;
    await dead.close();
    await until(() => held(got).length > 0);

    running = await startProject();
    saves = true;
    open = true;
    await until(() => kinds(got).includes('phone-ack'));
    expect(sends().map((message) => message.mid)).toEqual(['m1', 'm1']);
  });

  it('keeps the order of two messages sent while the project opens', async () => {
    const { got, phone } = seat();
    const { away } = lane();
    away.says({ ...send, chat: chat() }, phone);
    away.says({ ...send, mid: 'm2', cid: 'x2', chat: chat() }, phone);

    await until(() => kinds(got).filter((kind) => kind === 'phone-ack').length === 2);
    expect(sends().map((message) => message.mid)).toEqual(['m1', 'm2']);
  });

  it('gives a waiting message back and never delivers it', async () => {
    open = false;
    const { got, phone } = seat();
    const { away } = lane();
    away.says({ ...send, chat: chat() }, phone);
    await until(() => held(got).length > 0);

    away.says({ kind: 'phone-take-back', chat: chat(), cid: 'x1' }, phone);
    expect(got.at(-1)).toEqual({ kind: 'phone-taken-back', chat: chat(), cid: 'x1' });

    open = true;
    await pause();
    expect(sends()).toEqual([]);
  });

  it('does not give back a message the other project already has', async () => {
    saves = false;
    const { got, phone } = seat();
    const { away } = lane();
    away.says({ ...send, chat: chat() }, phone);
    await until(() => sends().length === 1);

    away.says({ kind: 'phone-take-back', chat: chat(), cid: 'x1' }, phone);

    expect(kinds(got)).not.toContain('phone-taken-back');
  });

  it('keeps the message on the phone where no desktop app can open projects', () => {
    const { got, phone } = seat();
    elsewhere({ projects: () => listed, current: here, images: () => tmp() }).says({ ...send, chat: chat() }, phone);

    expect(got).toEqual([{ kind: 'phone-held', cid: 'x1', chat: chat() }]);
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

  it('delivers to a chat with no project while a project is open', async () => {
    home = tmp();
    const free = project('Feega', home);
    const { got, phone } = seat();
    lane().away.says({ ...send, chat: `away:${projectKey(free)}:c1` }, phone);

    await until(() => kinds(got).includes('phone-ack'));
    expect(sends()).toHaveLength(1);
  });

  it('has the other project take up a chat kept only on its disk', async () => {
    known = [];
    onDisk = ['c1'];
    const { got, phone } = seat();
    lane().away.says({ ...send, chat: chat() }, phone);

    await until(() => kinds(got).includes('phone-ack'));
    expect(heard.slice(0, 3).map((message) => message.kind)).toEqual(['ai-list', 'ai-open', 'ai-send']);
    expect(sends()).toHaveLength(1);
  });

  it('refuses a message for a chat its project does not have', async () => {
    known = [];
    const { got, phone } = seat();
    lane().away.says({ ...send, chat: chat() }, phone);

    await until(() => lost(got).length > 0);
    await pause();
    expect(lost(got)).toEqual([{ kind: 'message-refused', of: 'ai-send', cid: 'x1', chat: chat() }]);
    expect(sends()).toEqual([]);
  });

  it('refuses a waiting message when its project leaves the recents', async () => {
    open = false;
    const { got, phone } = seat();
    lane().away.says({ ...send, chat: chat() }, phone);
    await until(() => held(got).length > 0);

    listed = [here];
    open = true;

    await until(() => lost(got).length > 0);
    expect(lost(got)).toMatchObject([{ cid: 'x1', chat: chat() }]);
    expect(sends()).toEqual([]);
  });

  it('refuses a message for a project that is not listed', () => {
    listed = [here];
    const { got, phone } = seat();
    lane().away.says({ ...send, chat: chat() }, phone);

    expect(got).toMatchObject([{ kind: 'message-refused', of: 'ai-send', cid: 'x1' }]);
  });

  it('keeps the message while the desktop app has no address for the project', async () => {
    addressed = false;
    const { got, phone } = seat();
    lane().away.says({ ...send, chat: chat() }, phone);
    await until(() => held(got).length > 0);

    addressed = true;
    await until(() => kinds(got).includes('phone-ack'));
    expect(sends()).toHaveLength(1);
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
