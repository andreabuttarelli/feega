import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { ChatPlace, writeAddress } from '../../../../packages/chat-address/src';
import { TEAM_LIMITS } from '../../agents/team';
import { ToView, type ViewMessage } from '../../messages';
import { detachedRuns } from '../agent-runs/detached/client';
import type { RunFiles } from '../agent-runs/detached/run-files';
import { runSupervisor, type Supervisor } from '../agent-runs/detached/supervisor';
import type { SupervisorSpec } from '../agent-runs/detached/wire';
import { dirKey } from '../chats/all-chats';
import { chatFilesOf } from '../chats/chat-files';
import { groupLink } from '../chats/group-link';
import { editorRegistry } from '../local-bridge/editors';
import { startBridge, type Bridge } from '../local-bridge/server';
import { AcpId } from './acp-agents';
import { openAcpAgent } from './acp-session';
import { aiChat, ReplyTo, type ChatRecord } from './ai-chat';
import { AgentEventKind, type OpenAgent } from './agent-session';
import { imageStore } from './image-store';
import { Policy } from './permission-policy';
import { ItemKind, type Item } from './transcript';

const FAKE = fileURLToPath(new URL('./fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 15_000;
const ME = 'user-me';
const VISITOR = 'user-visitor';

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const closers: (() => unknown)[] = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) {
    await close();
  }
});

function desk() {
  const home = mkdtempSync(join(tmpdir(), 'group-'));
  const settings = join(home, 'settings.json');
  const registry = editorRegistry({ dir: join(home, 'editors') });
  const supervisors: Supervisor[] = [];
  const dirs: string[] = [];
  let groups: string[][] = [];
  let ids = 0;

  const write = () => writeFileSync(settings, JSON.stringify({ recents: dirs.map((dir) => ({ dir, at: 0 })), chatRail: { pins: [], groups: groups.map((chats, at) => ({ id: `g${at}`, name: null, chats })) } }));

  closers.push(async () => {
    await Promise.all(supervisors.map((each) => each.stop()));
    rmSync(home, { recursive: true, force: true });
  });

  async function project(name: string, { supervised = false } = {}) {
    const root = join(home, name);
    mkdirSync(root);
    dirs.push(root);
    write();
    const sent: ViewMessage[] = [];
    let stored: ChatRecord[] = [];
    const detached = supervised
      ? detachedRuns({
          dir: join(home, `runs-${name}`),
          now: Date.now,
          readyMs: WAIT_MS,
          stopWaitMs: 50,
          alive: () => true,
          kill: () => undefined,
          spawn: (files: RunFiles) => {
            const spec = JSON.parse(readFileSync(files.spec, 'utf8')) as SupervisorSpec;
            void runSupervisor({ files, spec, open: openAcpAgent, now: Date.now, lingerMs: 60_000 }).then((each) => supervisors.push(each));
          }
        })
      : undefined;
    const open: OpenAgent = (_launch, deps) => (detached ? detached.open : openAcpAgent)({ command: process.execPath, args: [FAKE] }, deps);
    const archive = chatFilesOf(() => root, ME, () => null);
    const chat = aiChat({
      keeper: ME,
      root: () => root,
      env: () => ({ path: ['/bin'], home: '/h', exists: (path) => path.startsWith('/bin/'), appName: '', extensions: [] }),
      open,
      detached,
      archive,
      confirm: async () => true,
      where: () => '',
      view: () => null,
      adapters: { ready: () => true, install: async () => undefined, launch: () => ({ command: '/node', args: [] }), runtime: () => ({ kind: 'private' }) },
      post: (message) => void sent.push(message),
      write: async () => undefined,
      record: async () => undefined,
      policy: { get: () => Policy.Ask, set: () => undefined },
      store: { load: () => stored, save: (records) => void (stored = records) },
      now: Date.now,
      newId: () => `${name}-${++ids}`,
      created: () => undefined,
      configured: () => undefined,
      images: imageStore({ dir: join(root, 'images'), maxBytes: 1024 }),
      mcp: () => [],
      agents: async () => [],
      alerts: { raise: async () => undefined, clear: () => undefined },
      idleMs: 60_000,
      group: { project: () => root, link: groupLink({ settings: () => readFileSync(settings, 'utf8'), editors: registry.list, keeper: ME }) }
    });
    const bridge: Bridge = await startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null, team: { list: chat.team, message: chat.message, reply: chat.reply, group: chat.groupOf }, group: chat.group });
    const entry = { projectRoot: root, port: bridge.port, token: bridge.token, pid: process.pid, lastActiveAt: 1 };
    registry.save(entry);
    const shut = async () => {
      registry.drop(entry);
      chat.close();
      await bridge.close();
    };
    closers.push(shut);

    const items = (id: string): Item[] => chat.transcripts.of(id)?.items ?? [];
    const textIn = (id: string) => sent.flatMap((m) => (m.kind === ToView.AiEvent && m.chat === id && m.event.kind === AgentEventKind.Text ? [m.event.text] : [])).join('');
    const peersIn = (id: string) => items(id).flatMap((item) => (item.kind === ItemKind.Peer ? [item] : []));
    const start = async (author?: string) => (await chat.start(AcpId.OpenCode, null, undefined, undefined, undefined, author))!;
    const addressOf = (id: string) => writeAddress({ place: ChatPlace.Here, project: dirKey(root)!, chat: id });
    const ask = (from: string, to: string, text: string) => chat.message({ from, to, text, reply: ReplyTo.Thread });
    const busy = (id: string) => sent.flatMap((m) => (m.kind === ToView.AiChats ? [m.chats] : [])).at(-1)?.find((row) => row.id === id)?.running === true;

    return { chat, root, sent, items, textIn, peersIn, start, addressOf, ask, busy, shut };
  }

  return {
    project,
    home,
    group: (...chats: string[]) => {
      groups = [...groups, chats];
      write();
    }
  };
}

describe('two chats of a group', () => {
  it('one asks the other by chat and the reply comes back to its own chat, each with a name and a face', async () => {
    const d = desk();
    const shop = await d.project('shop');
    const first = await shop.start();
    const second = await shop.start();
    d.group(first, second);

    const sent = await shop.ask(first, shop.addressOf(second), 'hello');

    expect(sent).toMatchObject({ ok: true, later: true });
    await eventually(() => shop.peersIn(first).length === 1);
    const [asked] = shop.peersIn(second);
    const [replied] = shop.peersIn(first);
    expect(asked).toMatchObject({ text: 'hello', from: { slug: first, provider: AcpId.OpenCode, address: shop.addressOf(first) } });
    expect(replied).toMatchObject({ text: 'Hello', from: { slug: second, address: shop.addressOf(second) } });
    expect(asked!.from.name).not.toBe(replied!.from.name);
    expect(asked!.from.face).toBeDefined();
  });

  it('are told who is in the group at their next turn, without a turn of their own', async () => {
    const d = desk();
    const shop = await d.project('shop');
    const first = await shop.start();
    const second = await shop.start();
    await shop.chat.send('hello', null, [], first);
    d.group(first, second);

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(shop.items(second)).toEqual([]);

    await shop.chat.send('echo', null, [], first);

    expect(shop.textIn(first)).toContain('Your group changed.');
    expect(shop.textIn(first)).toContain(shop.addressOf(second));
    await expect(shop.chat.groupOf(first)).resolves.toMatchObject([{ to: shop.addressOf(second), provider: AcpId.OpenCode, project: 'shop' }]);
  });

  it('cannot be reached from outside the group', async () => {
    const d = desk();
    const shop = await d.project('shop');
    const [first, second, outside] = [await shop.start(), await shop.start(), await shop.start()];
    d.group(first, second);

    const sent = await shop.ask(outside, shop.addressOf(first), 'hello');

    expect(sent).toMatchObject({ ok: false, error: expect.stringContaining('not in your group') });
    expect(shop.items(first)).toEqual([]);
  });

  it('refuses a chat on another computer', async () => {
    const d = desk();
    const shop = await d.project('shop');
    const first = await shop.start();

    const sent = await shop.ask(first, writeAddress({ place: ChatPlace.Computer, computer: 'mini', project: 'ab', chat: 'x' }), 'hello');

    expect(sent).toEqual({ ok: false, error: 'That chat is on another computer.' });
  });

  it('keeps the limit of messages for each message of the person', async () => {
    const d = desk();
    const shop = await d.project('shop');
    const first = await shop.start();
    const second = await shop.start();
    d.group(first, second);
    void shop.chat.send('park', null, [], first);
    await eventually(() => shop.textIn(first).includes('parked'));
    for (let sent = 0; sent < TEAM_LIMITS.maxMessages; sent++) {
      await shop.ask(first, shop.addressOf(second), 'hello');
    }

    const over = await shop.ask(first, shop.addressOf(second), 'hello');

    expect(over).toMatchObject({ ok: false, error: expect.stringContaining('agent messages') });
    await shop.chat.cancel(first);
  });

  it('never loops back along the chain', async () => {
    const d = desk();
    const shop = await d.project('shop');
    const first = await shop.start();
    const second = await shop.start();
    d.group(first, second);
    await shop.ask(first, shop.addressOf(second), 'park');
    await eventually(() => shop.textIn(second).includes('parked'));

    const back = await shop.ask(second, shop.addressOf(first), 'hello');

    expect(back).toMatchObject({ ok: false, error: expect.stringContaining('already in this conversation') });
    await shop.chat.cancel(second);
  });

  it('do not answer a question the other one is asking the person', async () => {
    const d = desk();
    const shop = await d.project('shop');
    const first = await shop.start();
    const second = await shop.start();
    d.group(first, second);
    void shop.chat.send('write a.txt', null, [], second);
    await eventually(() => shop.items(second).some((item) => item.kind === ItemKind.Permission));

    await shop.ask(first, shop.addressOf(second), 'hello');
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(shop.items(second).find((item) => item.kind === ItemKind.Permission)).not.toHaveProperty('answer');
    expect(shop.peersIn(second)).toEqual([]);
    await shop.chat.cancel(second);
  });
});

describe('a colleague in a shared project', () => {
  it('neither lists nor reaches the chats of another person', async () => {
    const d = desk();
    const shop = await d.project('shop');
    const mine = await shop.start();
    const theirs = await shop.start(VISITOR);
    d.group(mine, theirs);

    await expect(shop.chat.groupOf(theirs)).resolves.toEqual([]);
    await expect(shop.chat.groupOf(mine)).resolves.toEqual([]);
    await expect(shop.ask(theirs, shop.addressOf(mine), 'hello')).resolves.toMatchObject({ ok: false });
    await expect(shop.ask(mine, shop.addressOf(theirs), 'hello')).resolves.toMatchObject({ ok: false });
    await expect(shop.chat.group.card(theirs)).resolves.toBeNull();
    expect(shop.items(mine)).toEqual([]);
  });

  it('cannot deliver to a chat by a made up request', async () => {
    const d = desk();
    const shop = await d.project('shop');
    const first = await shop.start();
    const outside = await shop.start();

    const sent = await shop.chat.group.receive({ from: { chat: outside, project: 'x', projectName: 'x', name: 'Mallory', face: { shape: 'x', color: 'x', face: 'x' } as never, provider: AcpId.OpenCode }, to: first, text: 'hello', run: 'r1', origin: outside, chats: [outside], messages: 1 });

    expect(sent).toMatchObject({ ok: false });
    expect(shop.items(first)).toEqual([]);
  });
});

describe('a group across two projects', () => {
  const pair = async (d: ReturnType<typeof desk>) => {
    const shop = await d.project('shop');
    const docs = await d.project('docs');
    const here = await shop.start();
    const there = await docs.start();
    d.group(here, there);

    return { shop, docs, here, there };
  };

  it('delivers to the other project, which works in its own folder, and brings the reply back', async () => {
    const d = desk();
    const { shop, docs, here, there } = await pair(d);

    await expect(shop.chat.groupOf(here)).resolves.toMatchObject([{ to: docs.addressOf(there), project: 'docs' }]);
    const sent = await shop.ask(here, docs.addressOf(there), 'cwd');

    expect(sent).toMatchObject({ ok: true });
    await eventually(() => shop.peersIn(here).length === 1);
    expect(shop.peersIn(here)[0]!.text).toContain('/docs');
    expect(docs.peersIn(there)[0]).toMatchObject({ from: { slug: here, address: shop.addressOf(here) } });
  });

  it('refuses when the other project is closed, and says so', async () => {
    const d = desk();
    const { shop, docs, here, there } = await pair(d);
    await shop.chat.send('hello', null, [], here);
    await docs.chat.send('hello', null, [], there);
    const address = docs.addressOf(there);
    await docs.shut();

    const sent = await shop.ask(here, address, 'hello');

    expect(sent).toMatchObject({ ok: false, error: expect.stringContaining('docs, which is closed') });
  });

  it('is stopped whole from where it began', async () => {
    const d = desk();
    const { shop, docs, here, there } = await pair(d);
    await shop.ask(here, docs.addressOf(there), 'park');
    await eventually(() => docs.textIn(there).includes('parked'));

    await shop.chat.cancel(here);

    await eventually(() => !docs.busy(there));
    expect(shop.peersIn(here)).toEqual([]);
  });

  it('is stopped whole from the other project', async () => {
    const d = desk();
    const { shop, docs, here, there } = await pair(d);
    void shop.chat.send('park', null, [], here);
    await eventually(() => shop.textIn(here).includes('parked'));
    await shop.ask(here, docs.addressOf(there), 'park');
    await eventually(() => docs.textIn(there).includes('parked'));

    await docs.chat.cancel(there);

    await eventually(() => !shop.busy(here));
    await eventually(() => !docs.busy(there));
  });

  it('counts the messages of both projects against the same person message', async () => {
    const d = desk();
    const { shop, docs, here, there } = await pair(d);
    const other = await docs.start();
    d.group(other);
    void shop.chat.send('park', null, [], here);
    await eventually(() => shop.textIn(here).includes('parked'));
    await shop.ask(here, docs.addressOf(there), 'park');
    await eventually(() => docs.textIn(there).includes('parked'));
    for (let sent = 1; sent < TEAM_LIMITS.maxMessages; sent++) {
      await shop.ask(here, docs.addressOf(there), 'hello');
    }

    const over = await shop.ask(here, docs.addressOf(there), 'hello');

    expect(over).toMatchObject({ ok: false, error: expect.stringContaining('agent messages') });
    await shop.chat.cancel(here);
  });
});

describe('a group behind the supervisor', () => {
  it('asks and answers through detached agents, and Stop ends the chain', async () => {
    const d = desk();
    const shop = await d.project('shop', { supervised: true });
    const docs = await d.project('docs', { supervised: true });
    const here = await shop.start();
    const there = await docs.start();
    d.group(here, there);

    await shop.ask(here, docs.addressOf(there), 'hello');
    await eventually(() => shop.peersIn(here).length === 1);
    await shop.ask(here, docs.addressOf(there), 'park');
    await eventually(() => docs.textIn(there).includes('parked'));
    await shop.chat.cancel(here);

    await eventually(() => !docs.busy(there));
    expect(shop.peersIn(here)[0]!.text).toBe('Hello');
  });
});
