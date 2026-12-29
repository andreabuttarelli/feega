import { describe, expect, it } from 'vitest';
import { Outbox } from './outbox';
import { OfflineTransport, remembering, Snapshots, type Shelf } from './offline';
import { EventKind, ItemKind, Route, type ThreadEvent, type Item, type Thread, type Transport } from './types';

const thread = (id: string): Thread => ({ id, agent: 'claude', title: `chat ${id}`, last: 'hi', updatedAt: 1, running: false, project: 'site' });
const item = (text: string): Item => ({ kind: ItemKind.Agent, text });

const memory = (): Shelf => {
  const held = new Map<string, string>();

  return {
    load: async (name) => held.get(name) ?? null,
    save: async (name, text) => (held.set(name, text), text.length),
    remove: async (name) => void held.delete(name),
    clear: async () => held.clear()
  };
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

  it('keeps whole chats, however long and however many', async () => {
    const snapshots = await Snapshots.open(memory());
    const many = Array.from({ length: 200 }, (_, i) => item(`i${i}`));
    for (let i = 0; i < 20; i++) {
      await remembering(live([], many), snapshots).history(`t${i}`);
    }

    expect(await new OfflineTransport(snapshots, null).history('t0')).toEqual(many);
  });

  it('keeps the reply that arrived while the chat was open', async () => {
    const snapshots = await Snapshots.open(memory());
    const open = { ...live([], []), watch: (_: string, hear: (event: ThreadEvent) => void) => (hear({ kind: EventKind.Mirrored, items: [item('streamed')] }), () => undefined) } as Transport;
    remembering(open, snapshots).watch('a', () => undefined);
    await snapshots.saved();

    expect(await snapshots.history('a')).toEqual([item('streamed')]);
  });

  it('drops the oldest pictures before any words when full', async () => {
    const snapshots = await Snapshots.open(memory(), 400);
    const pictured = { ...live([], [item('words')]), image: async (_: string, ref: { hash: string }) => ({ uri: `data:${ref.hash}:${'x'.repeat(150)}` }) } as unknown as Transport;
    const seen = remembering(pictured, snapshots);
    await seen.history('a');
    await seen.image('a', { hash: 'old', mimeType: 'image/png' });
    await seen.image('a', { hash: 'new', mimeType: 'image/png' });
    await seen.image('a', { hash: 'newest', mimeType: 'image/png' });
    await snapshots.saved();

    expect(await snapshots.picture('old')).toBeNull();
    expect(await snapshots.picture('newest')).not.toBeNull();
    expect(await snapshots.history('a')).toEqual([item('words')]);
  });

  it('shows a saved picture when the computer is away', async () => {
    const snapshots = await Snapshots.open(memory());
    const pictured = { ...live([], []), image: async () => ({ uri: 'data:picture' }) } as unknown as Transport;
    await remembering(pictured, snapshots).image('a', { hash: 'h', mimeType: 'image/png' });

    expect(await new OfflineTransport(snapshots, null).image('a', { hash: 'h', mimeType: 'image/png' })).toEqual({ uri: 'data:picture' });
  });

  it('forgets everything', async () => {
    const shelf = memory();
    const snapshots = await Snapshots.open(shelf);
    await remembering(live([thread('a')], [item('x')]), snapshots).history('a');
    await snapshots.forget();

    expect(await (await Snapshots.open(shelf)).history('a')).toEqual([]);
  });

  it('does not say there are no proposals when it simply cannot reach the computer', async () => {
    const offline = new OfflineTransport(await Snapshots.open(memory()), null);

    await expect(offline.proposals()).rejects.toThrow("Can't reach your computer.");
  });
});
