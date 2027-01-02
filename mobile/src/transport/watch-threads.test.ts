import { describe, expect, it, vi } from 'vitest';
import { homeOf } from '../state/home-chats';
import { ChatStatus } from '../state/status';
import { HostTransport, type HostLink } from './host';
import { OfflineTransport, remembering, Snapshots } from './offline';
import { TrailTransport } from './trail-transport';
import { trailsOf } from './trails';
import { Hub } from './hub';
import { Route, type Rail, type Thread, type Transport } from './types';

const thread = (id: string, over: Partial<Thread> = {}): Thread => ({ id, agent: 'claude', title: id, last: '', updatedAt: 1, running: false, project: 'site', ...over });

const fakeLink = () => {
  const sent: any[] = [];
  const handlers = new Set<(message: any) => void>();
  const link: HostLink = {
    send: (message) => void sent.push(message),
    listen: (handle) => (handlers.add(handle), () => void handlers.delete(handle)),
    closed: () => () => undefined
  };

  return { link, sent, hear: (message: unknown) => handlers.forEach((handle) => handle(message)) };
};

const fakeSource = (id: string) => {
  let emit: ((list: { threads: Thread[]; rail: Rail | null }) => void) | null = null;
  const transport = {
    route: Route.Host,
    listThreads: async () => [],
    watchThreads: (listener: (list: { threads: Thread[]; rail: Rail | null }) => void) => {
      emit = listener;

      return () => {
        emit = null;
      };
    }
  } as unknown as Transport;

  return { source: { id, label: id, transport }, emit: (threads: Thread[], rail: Rail | null) => emit?.({ threads, rail }) };
};

describe('a host that sends the list by itself', () => {
  it('hears an ai-chats nobody asked for and reads its threads and rail', () => {
    const { link, sent, hear } = fakeLink();
    const heard: { threads: Thread[]; rail: Rail | null }[] = [];
    const stop = new HostTransport(link).watchThreads!((list) => heard.push(list));

    expect(sent).toEqual([]);
    hear({
      kind: 'ai-chats',
      active: null,
      chats: [{ id: 'c1', agent: 'claude', title: 'Hero', updatedAt: 4, running: true }],
      draft: { id: 'c2', agent: 'claude', title: '', cwd: '/Users/ada/code/shop', updatedAt: 5, running: false },
      rail: { groups: [{ id: 'g', name: 'Pair', chats: ['c1', 'c2'] }], pins: ['g'] }
    });

    expect(heard).toHaveLength(1);
    expect(heard[0].threads.map((one) => [one.id, one.title, one.project, one.running])).toEqual([
      ['c2', 'New chat', 'shop', false],
      ['c1', 'Hero', '', true]
    ]);
    expect(heard[0].rail).toEqual({ groups: [{ id: 'g', name: 'Pair', chats: ['c1', 'c2'] }], pins: ['g'] });
    stop();
  });

  it('turns the row of a chat from working to idle without asking', () => {
    const { link, sent, hear } = fakeLink();
    const statuses: ChatStatus[] = [];
    new HostTransport(link).watchThreads!(({ threads }) => statuses.push(homeOf(threads, [], null, '')[0].status));

    hear({ kind: 'ai-chats', active: null, chats: [{ id: 'c1', agent: 'claude', title: 'Hero', updatedAt: 1, running: true }] });
    hear({ kind: 'ai-chats', active: null, chats: [{ id: 'c1', agent: 'claude', title: 'Hero', last: 'Done.', updatedAt: 2, running: false }] });

    expect(statuses).toEqual([ChatStatus.Working, ChatStatus.Idle]);
    expect(sent).toEqual([]);
  });

  it('gives no rail when an old computer sends none', () => {
    const { link, hear } = fakeLink();
    const heard: (Rail | null)[] = [];
    new HostTransport(link).watchThreads!(({ rail }) => heard.push(rail));

    hear({ kind: 'ai-chats', active: null, chats: [{ id: 'c1', agent: 'claude', title: 'Hero', updatedAt: 1, running: false }] });

    expect(heard).toEqual([null]);
  });
});

describe('a hub of several computers that send their lists', () => {
  it('keeps each computer rail on its own threads', () => {
    const mac = fakeSource('mac');
    const pc = fakeSource('pc');
    const heard: { threads: Thread[]; rail: Rail | null }[] = [];
    new Hub([mac.source, pc.source]).watchThreads!((list) => heard.push(list));

    mac.emit(
      [thread('c1', { updatedAt: 10 }), thread('c2', { updatedAt: 5 })],
      { groups: [{ id: 'g', name: 'Mac group', chats: ['c1', 'c2'] }], pins: ['c1'] }
    );
    pc.emit(
      [thread('c1', { updatedAt: 20 }), thread('c3', { updatedAt: 15 })],
      { groups: [{ id: 'g', name: 'PC group', chats: ['c1', 'c3'] }], pins: ['c1'] }
    );

    const last = heard[heard.length - 1];
    expect(last.threads.map((one) => one.id)).toEqual(['pc|c1', 'pc|c3', 'mac|c1', 'mac|c2']);
    expect(last.rail?.groups).toEqual([
      { id: 'mac|g', name: 'Mac group', chats: ['mac|c1', 'mac|c2'] },
      { id: 'pc|g', name: 'PC group', chats: ['pc|c1', 'pc|c3'] }
    ]);
    expect(last.rail?.pins).toEqual(['mac|c1', 'pc|c1']);
  });

  it('names the chats of another project by the id of the row the hub shows', () => {
    const mac = fakeSource('mac');
    const heard: { threads: Thread[]; rail: Rail | null }[] = [];
    new Hub([mac.source]).watchThreads!((list) => heard.push(list));

    mac.emit([thread('away:k:c1'), thread('c2')], { groups: [{ id: 'g', name: 'Pair', chats: ['c1', 'c2'] }], pins: ['g'] });

    expect(heard[0].rail).toEqual({ groups: [{ id: 'mac|g', name: 'Pair', chats: ['mac|away:k:c1', 'mac|c2'] }], pins: ['mac|g'] });
  });

  it('has no rail when every computer sends none', () => {
    const mac = fakeSource('mac');
    const heard: { threads: Thread[]; rail: Rail | null }[] = [];
    new Hub([mac.source]).watchThreads!((list) => heard.push(list));

    mac.emit([thread('c1')], null);

    expect(heard[0].rail).toBeNull();
  });

  it('keeps the chats of a computer that cannot send its list', async () => {
    const mac = fakeSource('mac');
    const old = { id: 'old', label: 'old', transport: { listThreads: async () => [thread('o1')] } as unknown as Transport };
    const heard: { threads: Thread[]; rail: Rail | null }[] = [];
    new Hub([mac.source, old]).watchThreads!((list) => heard.push(list));

    mac.emit([thread('c1')], { groups: [], pins: [] });
    await new Promise((resolve) => setTimeout(resolve));

    expect(heard.at(-1)!.threads.map((one) => one.id).sort()).toEqual(['mac|c1', 'old|o1']);
  });

  it('does not wait for a computer that fails', async () => {
    const mac = fakeSource('mac');
    const broken = { id: 'off', label: 'off', transport: { listThreads: () => Promise.reject(new Error('off')) } as unknown as Transport };
    const heard: { threads: Thread[]; rail: Rail | null }[] = [];
    new Hub([mac.source, broken]).watchThreads!((list) => heard.push(list));

    mac.emit([thread('c1')], null);
    await new Promise((resolve) => setTimeout(resolve));

    expect(heard.at(-1)!.threads.map((one) => one.id)).toEqual(['mac|c1']);
  });
});

describe('the layers between the link and the list', () => {
  it('passes the live list through a chat that moved between projects', async () => {
    let held: string | null = null;
    const trails = await trailsOf({ load: async () => held, save: async (text) => void (held = text) });
    await trails.begin('trail:1', { chat: 'mac|c1', project: 'site' });
    const mac = fakeSource('mac');
    const heard: { threads: Thread[]; rail: Rail | null }[] = [];
    new TrailTransport(new Hub([mac.source]), trails).watchThreads((list) => heard.push(list));
    const id = trails.holding('mac|c1')!.id;

    mac.emit([thread('c1'), thread('c2')], { groups: [{ id: 'g', name: null, chats: ['c1', 'c2'] }], pins: ['c1'] });

    expect(heard[0].threads.map((one) => one.id).sort()).toEqual([id, 'mac|c2'].sort());
    expect(heard[0].rail).toEqual({ groups: [{ id: 'mac|g', name: null, chats: [id, 'mac|c2'] }], pins: [id] });
  });

  it('keeps the live list and its groups for when the computer is off', async () => {
    const files = new Map<string, string>();
    const shelf = { load: async (name: string) => files.get(name) ?? null, save: async (name: string, text: string) => (files.set(name, text), text.length), remove: async (name: string) => void files.delete(name), clear: async () => files.clear() };
    const snapshots = await Snapshots.open(shelf);
    const mac = fakeSource('mac');
    const rail = { groups: [{ id: 'g', name: 'Pair', chats: ['c1', 'c2'] }], pins: ['g'] };
    remembering(mac.source.transport, snapshots).watchThreads!(() => undefined);
    mac.emit([thread('c1', { running: true }), thread('c2')], rail);
    await snapshots.saved();

    const heard: { threads: Thread[]; rail: Rail | null }[] = [];
    new OfflineTransport(await Snapshots.open(shelf), null).watchThreads((list) => heard.push(list));

    expect(heard[0].rail).toEqual(rail);
    expect(heard[0].threads).toMatchObject([{ id: 'c1', running: false, offline: true }, { id: 'c2', offline: true }]);
  });

  it('says nothing about a live list the computer does not offer', async () => {
    const plain = { listThreads: async () => [] } as unknown as Transport;

    expect(remembering(plain, await Snapshots.open({ load: async () => null, save: async () => 0, remove: async () => undefined, clear: async () => undefined })).watchThreads).toBeUndefined();
  });
});

describe('the rail a computer gave once', () => {
  const rail: Rail = { groups: [], pins: ['c1'] };
  const shelf = () => {
    const held = new Map<string, string>();

    return { load: async (name: string) => held.get(name) ?? null, save: async (name: string, text: string) => (held.set(name, text), text.length), remove: async (name: string) => void held.delete(name), clear: async () => held.clear() };
  };
  const listed = (transport: Transport) => {
    const heard: (Rail | null)[] = [];
    new Hub([{ id: 'mac', label: 'Mac', transport }]).watchThreads!((list) => heard.push(list.rail));

    return heard;
  };

  it('comes with the first list of a new link to the same computer', async () => {
    const snapshots = await Snapshots.open(shelf());
    snapshots.keepRail(rail);

    const heard = listed(remembering(fakeSource('mac').source.transport, snapshots));

    await vi.waitFor(() => expect(heard).toHaveLength(1));
    expect(heard[0]?.pins).toEqual(['mac|c1']);
  });

  it('stays while the computer sends a list without it', async () => {
    const snapshots = await Snapshots.open(shelf());
    const mac = fakeSource('mac');
    const heard = listed(remembering(mac.source.transport, snapshots));

    mac.emit([thread('c1')], rail);
    mac.emit([thread('c1')], null);

    await vi.waitFor(() => expect(heard.length).toBeGreaterThan(1));
    expect(heard.at(-1)?.pins).toEqual(['mac|c1']);
    expect(snapshots.rail()).toEqual(rail);
  });
});
