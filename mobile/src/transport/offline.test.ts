import { describe, expect, it } from 'vitest';
import { Outbox } from './outbox';
import { OfflineTransport, remembering, Snapshots, type SnapshotStore } from './offline';
import { ItemKind, Route, type Item, type Thread, type Transport } from './types';

const thread = (id: string): Thread => ({ id, agent: 'claude', title: `chat ${id}`, last: 'hi', updatedAt: 1, running: false, project: 'site' });
const item = (text: string): Item => ({ kind: ItemKind.Agent, text });

const memory = (): SnapshotStore => {
  let held: string | null = null;

  return { load: async () => held, save: async (text) => void (held = text) };
};

const live = (threads: Thread[], items: Item[]): Transport =>
  ({ route: Route.Host, listThreads: async () => threads, history: async () => items }) as unknown as Transport;

describe('what the phone shows when the computer cannot be reached', () => {
  it('shows the chats it last saw, marked offline, never demo data', async () => {
    const snapshots = await Snapshots.open(memory());
    await remembering(live([thread('a'), thread('b')], []), snapshots).listThreads();
    const offline = new OfflineTransport(snapshots, null);

    expect(await offline.listThreads()).toEqual([
      { ...thread('a'), offline: true },
      { ...thread('b'), offline: true }
    ]);
  });

  it('shows the history of a chat it saw open', async () => {
    const snapshots = await Snapshots.open(memory());
    await remembering(live([], [item('first'), item('second')]), snapshots).history('a');

    expect(await new OfflineTransport(snapshots, null).history('a')).toEqual([item('first'), item('second')]);
    expect(await new OfflineTransport(snapshots, null).history('never-opened')).toEqual([]);
  });

  it('survives quitting the app', async () => {
    const store = memory();
    const first = await Snapshots.open(store);
    await remembering(live([thread('a')], [item('x')]), first).listThreads();
    await first.saved();

    expect(await new OfflineTransport(await Snapshots.open(store), null).listThreads()).toHaveLength(1);
  });

  it('keeps a message written meanwhile for when the computer is back', async () => {
    let held: string | null = null;
    const outbox = await Outbox.open({ load: async () => held, save: async (text) => void (held = text) }, () => 'm1');
    await new OfflineTransport(await Snapshots.open(memory()), outbox).send('a', 'later');

    expect(outbox.waiting()).toEqual([{ cid: 'm1', message: { kind: 'ai-send', text: 'later', context: null, images: [], chat: 'a' } }]);
  });

  it('does not queue pictures: they need the computer to be reachable', async () => {
    const outbox = await Outbox.open({ load: async () => null, save: async () => undefined }, () => 'm1');
    const offline = new OfflineTransport(await Snapshots.open(memory()), outbox);

    await expect(offline.send('a', 'look', { context: null, files: [], pictures: [{ mimeType: 'image/jpeg', data: 'AAAA' }] })).rejects.toThrow(/pictures need your computer/i);
    expect(outbox.waiting()).toEqual([]);
  });

  it('says so instead of pretending when asked to do what needs the computer', async () => {
    const offline = new OfflineTransport(await Snapshots.open(memory()), null);

    await expect(offline.start('new')).rejects.toThrow(/reach your computer/i);
    await expect(offline.stop('a')).rejects.toThrow(/reach your computer/i);
  });

  it('keeps only the latest chats and the latest items', async () => {
    const snapshots = await Snapshots.open(memory());
    const many = Array.from({ length: 80 }, (_, i) => item(`i${i}`));
    await remembering(live(Array.from({ length: 60 }, (_, i) => thread(`t${i}`)), many), snapshots).listThreads();
    await remembering(live([], many), snapshots).history('t1');
    const offline = new OfflineTransport(snapshots, null);

    expect((await offline.listThreads()).length).toBeLessThanOrEqual(30);
    expect((await offline.history('t1')).length).toBeLessThanOrEqual(60);
    expect((await offline.history('t1')).at(-1)).toEqual(item('i79'));
  });

  it('does not say there are no proposals when it simply cannot reach the computer', async () => {
    const offline = new OfflineTransport(await Snapshots.open({ load: async () => null, save: async () => undefined }), null);

    await expect(offline.proposals()).rejects.toThrow("Can't reach your computer.");
  });
});
