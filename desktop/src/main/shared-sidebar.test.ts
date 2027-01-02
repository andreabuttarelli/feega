import { existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ComputerLine } from '../../../inspect/src/host/peer/computer-link';
import type { ComputerChat, ComputerList } from '../../../inspect/src/host/peer/computer-lines';
import { ChatState, type DeskChat } from '../../../inspect/src/webview/project-menu';
import { emptySynced, railOf, sameSynced, type SyncedRail } from '../../../inspect/src/webview/rail-sync';
import { railDesk, type RailStore } from './desk-rail';
import { sidebarRowsPath, writeSidebarRows } from './sidebar-rows';
import { deskChatOf, mergeRows, sharedSidebar, type SharedSidebar } from './shared-sidebar';
import { settingsStore } from './store';

type Message = { kind?: string; [field: string]: unknown };

class FakeClock {
  time = 1_700_000_000_000;
  private timers: { at: number; run: () => void; cancelled: boolean }[] = [];

  now = () => this.time;

  later = (ms: number, run: () => void) => {
    const timer = { at: this.time + ms, run, cancelled: false };
    this.timers.push(timer);

    return () => {
      timer.cancelled = true;
    };
  };
}

type Peer = {
  id: string;
  name: string;
  online: boolean;
  email: string | null;
  dir: string;
  hostRows: ComputerChat[];
  localDesk: DeskChat[];
  store: ReturnType<typeof settingsStore>;
  rail: ReturnType<typeof railDesk>;
  service: SharedSidebar | null;
  incoming: Set<FakeLink>;
  publishes: number;
  publish: () => void;
  sendList: (link: FakeLink) => void;
};

const flush = async () => {
  for (let at = 0; at < 24; at += 1) {
    await Promise.resolve();
  }
};

const wireRow = (row: ComputerChat): ComputerChat => ({ ...row });

class FakeLink implements ComputerLine {
  sent: Message[] = [];
  closed = false;
  readonly ended: Promise<void>;
  private listeners = new Set<(message: Message) => void>();
  private finish = () => undefined as void;

  constructor(private target: Peer) {
    this.ended = new Promise<void>((resolve) => {
      this.finish = () => resolve();
    });
  }

  say(message: Message): void {
    this.sent.push(message);
    const { kind } = message;
    if (kind === 'ai-list') {
      this.target.sendList(this);
      return;
    }
    if (kind === 'rail-merge') {
      this.target.service?.receive(message.synced);
      return;
    }
    if (kind === 'phone-ping') {
      this.push({ kind: 'phone-pong' });
    }
  }

  next(): Promise<never> {
    return new Promise<never>(() => undefined);
  }

  heard(listener: (message: Message) => void): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  push(message: Message): void {
    this.listeners.forEach((listener) => listener(message));
  }

  close(): void {
    this.closed = true;
    this.target.incoming.delete(this);
    this.finish();
  }

  lost(): void {
    this.close();
  }
}

const makePeer = (registry: Record<string, Peer>, id: string, name: string, hostRows: ComputerChat[], localDesk: DeskChat[], clock: FakeClock, peers?: string[]): Peer => {
  const dir = mkdtempSync(join(tmpdir(), `feega-shared-${id}-`));
  const store = settingsStore(dir) as ReturnType<typeof settingsStore> & RailStore;
  const peer = {
    id,
    name,
    online: true,
    email: 'ada@x.test',
    dir,
    hostRows,
    localDesk,
    store,
    incoming: new Set<FakeLink>(),
    publishes: 0
  } as unknown as Peer;
  const rail = railDesk(
    store,
    (synced) => {
      peer.service?.sendRail(synced);
      peer.publish();
    },
    () => `${id}-group`
  );
  peer.rail = rail;
  peer.publish = () => {
    peer.publishes += 1;
    const synced = rail.synced();
    const message = { kind: 'ai-chats', chats: peer.hostRows.map(wireRow), rail: { ...railOf(synced), synced } };
    peer.incoming.forEach((link) => link.push(message));
  };
  peer.sendList = (link: FakeLink) => {
    const synced = rail.synced();
    link.push({ kind: 'ai-chats', chats: peer.hostRows.map(wireRow), rail: { ...railOf(synced), synced } });
  };
  const service = sharedSidebar({
    computers: async () =>
      Object.values(registry)
        .filter((one) => one.id !== id && (!peers || peers.includes(one.id)))
        .map((one) => ({ id: one.id, name: one.name, online: one.online })),
    open: async (computer) => {
      const target = registry[computer];
      if (!target || !target.online) {
        throw new Error('unreachable');
      }
      const link = new FakeLink(target);
      target.incoming.add(link);

      return link;
    },
    rail: { synced: () => rail.synced(), merge: (incoming) => rail.merge(incoming) },
    account: { email: () => peer.email, follow: () => undefined },
    data: dir,
    changed: () => peer.publish(),
    now: clock.now,
    later: clock.later
  });
  peer.service = service;
  registry[id] = peer;

  return peer;
};

const desk = (id: string, projectName: string, over: Partial<DeskChat> = {}): DeskChat => ({
  project: projectName,
  projectName,
  icon: null,
  chat: id,
  title: id,
  agent: 'claude',
  slug: null,
  face: null,
  updatedAt: 1,
  state: ChatState.Idle,
  ...over
});

const chat = (id: string, cwd: string, over: ComputerChat = {}): ComputerChat => ({ id, agent: 'claude', slug: null, title: id, updatedAt: 1, cwd, running: false, waiting: false, ...over });

describe('the shared sidebar across computers', () => {
  it('maps rows from another computer and keeps local rows first when ids collide', () => {
    const list: ComputerList = {
      computer: 'studio',
      name: 'Studio',
      at: 1,
      online: true,
      rail: undefined,
      chats: [
        chat('c1', '/work/shop', { title: 'Hero', running: true, face: { shape: 'circle', color: '#fff', face: 'grin' } }),
        chat('away:abcdef:old', '/work/blog', { title: 'Old' }),
        chat('free1', '/Users/ada/Feega', { title: '', free: true }),
        chat('open0', '/work/shop', { title: '', open: true })
      ]
    };
    const rows = list.chats.map((row) => deskChatOf(list, row));

    expect(rows[0]).toMatchObject({ chat: 'c1', title: 'Hero', projectName: 'shop', state: ChatState.Working, computer: { id: 'studio', name: 'Studio', online: true, remote: 'c1' } });
    expect(rows[0]?.face).toEqual({ shape: 'circle', color: '#fff', face: 'grin' });
    expect(rows[1]).toMatchObject({ chat: 'old', projectKey: 'abcdef', projectName: 'blog', computer: { id: 'studio', name: 'Studio', online: true, remote: 'away:abcdef:old' } });
    expect(rows[2]).toMatchObject({ chat: 'free1', projectName: '', free: true });
    expect(rows[3]).toMatchObject({ chat: 'open0', title: '', open: true });

    const local = [desk('c1', 'local', { title: 'Mine' })];
    const remote = [desk('c1', 'remote', { title: 'Theirs' }), desk('b1', 'blog')];
    expect(mergeRows(local, remote).map((row) => [row.chat, row.title])).toEqual([['c1', 'Mine'], ['b1', 'b1']]);
  });

  it('converges on the same list and rail after changes on both sides while apart', async () => {
    const clock = new FakeClock();
    const registry: Record<string, Peer> = {};
    const a = makePeer(registry, 'A', 'Alpha', [chat('a1', '/work/shop'), chat('a2', '/work/shop')], [desk('a1', 'shop'), desk('a2', 'shop')], clock);
    const b = makePeer(registry, 'B', 'Beta', [chat('b1', '/work/blog')], [desk('b1', 'blog')], clock);
    a.online = false;
    b.online = false;

    expect(a.rail.act(JSON.stringify({ op: 'join', chat: 'a2', target: 'a1' }))).toBe(true);
    expect(b.rail.act(JSON.stringify({ op: 'pin', id: 'b1' }))).toBe(true);

    await a.service!.refresh();
    await b.service!.refresh();
    await flush();
    expect(a.service!.rows()).toEqual([]);
    expect(b.service!.rows()).toEqual([]);

    a.online = true;
    b.online = true;
    await a.service!.refresh();
    await b.service!.refresh();
    await flush();

    expect(a.service!.rows().map((row) => row.chat)).toEqual(['b1']);
    expect(a.service!.rows()[0]?.computer).toEqual({ id: 'B', name: 'Beta', online: true, remote: 'b1' });
    expect(b.service!.rows().map((row) => row.chat).sort()).toEqual(['a1', 'a2']);
    expect(b.service!.rows()[0]?.computer).toEqual({ id: 'A', name: 'Alpha', online: true, remote: 'a1' });

    const left = a.service!.chats(a.localDesk);
    const right = b.service!.chats(b.localDesk);
    expect(left.map((row) => row.chat).sort()).toEqual(['a1', 'a2', 'b1']);
    expect(right.map((row) => row.chat).sort()).toEqual(['a1', 'a2', 'b1']);
    expect(railOf(a.rail.synced())).toEqual(railOf(b.rail.synced()));
    expect(sameSynced(a.rail.synced(), b.rail.synced())).toBe(true);
    expect(railOf(a.rail.synced()).groups).toHaveLength(1);
    expect(railOf(a.rail.synced()).pins).toEqual(['b1']);
  });

  it('passes a state change at once and shows a computer off and back', async () => {
    const clock = new FakeClock();
    const registry: Record<string, Peer> = {};
    const a = makePeer(registry, 'A', 'Alpha', [chat('a1', '/work/shop')], [desk('a1', 'shop')], clock);
    const b = makePeer(registry, 'B', 'Beta', [chat('b1', '/work/blog')], [desk('b1', 'blog')], clock);
    await a.service!.refresh();
    await b.service!.refresh();
    await flush();

    b.hostRows = [chat('b1', '/work/blog', { running: true, waiting: true })];
    b.publish();
    expect(a.service!.rows().find((row) => row.chat === 'b1')?.state).toBe(ChatState.Waiting);

    b.online = false;
    await a.service!.refresh();
    await flush();
    expect(a.service!.rows().find((row) => row.chat === 'b1')?.computer?.online).toBe(false);

    b.online = true;
    await a.service!.refresh();
    await flush();
    expect(a.service!.rows().find((row) => row.chat === 'b1')?.computer?.online).toBe(true);
  });

  it('does not echo a merge that changes nothing', async () => {
    const clock = new FakeClock();
    const registry: Record<string, Peer> = {};
    const a = makePeer(registry, 'A', 'Alpha', [chat('a1', '/work/shop')], [desk('a1', 'shop')], clock);
    const b = makePeer(registry, 'B', 'Beta', [chat('b1', '/work/blog')], [desk('b1', 'blog')], clock);
    await a.service!.refresh();
    await b.service!.refresh();
    await flush();
    expect(a.rail.act(JSON.stringify({ op: 'pin', id: 'a1' }))).toBe(true);
    await flush();
    const before = a.publishes;

    const synced: SyncedRail = a.rail.synced();
    expect(b.service!.receive(synced)).toBe(false);
    expect(a.service!.receive(synced)).toBe(false);
    expect(a.publishes).toBe(before);
  });

  it('sends a third computer only its own rows and the merged rail', async () => {
    const clock = new FakeClock();
    const registry: Record<string, Peer> = {};
    const a = makePeer(registry, 'A', 'Alpha', [chat('a1', '/work/shop')], [desk('a1', 'shop')], clock);
    const b = makePeer(registry, 'B', 'Beta', [chat('b1', '/work/blog')], [desk('b1', 'blog')], clock);
    await a.service!.refresh();
    await b.service!.refresh();
    await flush();
    expect(a.rail.act(JSON.stringify({ op: 'pin', id: 'b1' }))).toBe(true);
    await flush();

    const c = makePeer(registry, 'C', 'Gamma', [chat('c1', '/work/docs')], [desk('c1', 'docs')], clock, ['A']);
    await c.service!.refresh();
    await flush();

    expect(c.service!.rows().map((row) => row.chat)).toEqual(['a1']);
    expect(c.service!.rows().every((row) => row.computer?.id === 'A')).toBe(true);
    expect(railOf(c.rail.synced()).pins).toEqual(['b1']);
  });

  it('keeps the last rows of a computer offline at the next start and drops them when removed or signed out', async () => {
    const clock = new FakeClock();
    const registry: Record<string, Peer> = {};
    const a = makePeer(registry, 'A', 'Alpha', [chat('a1', '/work/shop')], [desk('a1', 'shop')], clock);
    const b = makePeer(registry, 'B', 'Beta', [chat('b1', '/work/blog')], [desk('b1', 'blog')], clock);
    await a.service!.refresh();
    await b.service!.refresh();
    await flush();

    b.online = false;
    await a.service!.refresh();
    await flush();
    const file = sidebarRowsPath(a.dir);
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).mode & 0o777).toBe(0o600);

    let listed = [{ id: 'B', name: 'Beta', online: false }];
    let email: string | null = 'ada@x.test';
    const service = sharedSidebar({
      computers: async () => listed,
      open: async () => {
        throw new Error('offline');
      },
      rail: { synced: () => emptySynced(), merge: () => false },
      account: { email: () => email, follow: () => undefined },
      data: a.dir,
      changed: () => undefined,
      now: clock.now,
      later: clock.later
    });
    expect(service.rows().map((row) => [row.chat, row.computer?.online])).toEqual([['b1', false]]);

    listed = [];
    await service.refresh();
    await flush();
    expect(service.rows()).toEqual([]);
    expect(JSON.parse(readFileSync(file, 'utf8')).computers).toEqual([]);

    writeSidebarRows(a.dir, 'ada@x.test', [{ computer: 'B', name: 'Beta', chats: [chat('b1', '/work/blog')], rail: undefined, at: 1, online: false }]);
    email = null;
    await service.refresh();
    await flush();
    expect(existsSync(file)).toBe(false);
    expect(service.rows()).toEqual([]);
  });
});
