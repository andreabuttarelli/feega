import { describe, expect, it } from 'vitest';
import { Outbox, type OutboxStore } from './outbox';

const memory = (): OutboxStore & { held: string | null } => {
  const store = { held: null as string | null, load: async () => store.held, save: async (text: string) => void (store.held = text) };

  return store;
};

const shelf = () => {
  const kept = new Map<string, string>();

  return { kept, load: async (name: string) => kept.get(name) ?? null, save: async (name: string, text: string) => kept.set(name, text).size, remove: async (name: string) => void kept.delete(name) };
};

const PICTURE = { mimeType: 'image/jpeg', data: 'AAAA' };

let n = 0;
const newId = () => `m${++n}`;

describe('the outbox', () => {
  it('keeps a message until the computer acknowledges it', async () => {
    const outbox = await Outbox.open(memory(), newId);
    const first = outbox.add({ kind: 'ai-send', text: 'a' });
    outbox.add({ kind: 'ai-send', text: 'b' });
    outbox.ack(first.cid);

    expect(outbox.waiting().map((entry) => entry.message.text)).toEqual(['b']);
  });

  it('hands the waiting messages back in the order they were written', async () => {
    const outbox = await Outbox.open(memory(), newId);
    ['a', 'b', 'c'].forEach((text) => outbox.add({ kind: 'ai-send', text }));

    expect(outbox.waiting().map((entry) => entry.message.text)).toEqual(['a', 'b', 'c']);
  });

  it('keeps the pictures of a message across a restart, apart from the text', async () => {
    const store = { ...memory(), pictures: shelf() };
    const first = await Outbox.open(store, newId);
    first.add({ kind: 'ai-send', text: 'plain', images: [] });
    first.add({ kind: 'ai-send', text: 'look', images: [PICTURE] });
    await first.saved();

    expect(await store.load()).not.toContain(PICTURE.data);
    expect((await Outbox.open(store, newId)).waiting()).toEqual(first.waiting());
  });

  it('forgets the pictures once the message goes out', async () => {
    const store = { ...memory(), pictures: shelf() };
    const outbox = await Outbox.open(store, newId);
    const entry = outbox.add({ kind: 'ai-send', text: 'look', images: [PICTURE] });
    outbox.ack(entry.cid);
    await outbox.saved();

    expect(store.pictures.kept.size).toBe(0);
  });

  it('removes pictures it could not read back once the message goes out', async () => {
    const store = { ...memory(), pictures: shelf() };
    const first = await Outbox.open(store, newId);
    const { cid } = first.add({ kind: 'ai-send', text: 'look', images: [PICTURE] });
    await first.saved();
    const second = await Outbox.open({ ...store, pictures: { ...store.pictures, load: () => Promise.reject(new Error('unreadable')) } }, newId);
    second.ack(cid);
    await second.saved();

    expect(store.pictures.kept.size).toBe(0);
  });

  it('keeps the text when the pictures cannot be saved', async () => {
    const store = { ...memory(), pictures: { ...shelf(), save: () => Promise.reject(new Error('disk full')) } };
    const outbox = await Outbox.open(store, newId);
    outbox.add({ kind: 'ai-send', text: 'look', images: [PICTURE] });
    await outbox.saved();

    expect((await Outbox.open(store, newId)).waiting().map((entry) => entry.message)).toEqual([{ kind: 'ai-send', text: 'look', images: [] }]);
  });

  it('survives quitting the app', async () => {
    const store = memory();
    const first = await Outbox.open(store, newId);
    first.add({ kind: 'ai-send', text: 'late' });
    await first.saved();
    const second = await Outbox.open(store, newId);

    expect(second.waiting().map((entry) => entry.message.text)).toEqual(['late']);
  });

  it('forgets an acknowledged message for good', async () => {
    const store = memory();
    const first = await Outbox.open(store, newId);
    first.ack(first.add({ kind: 'ai-send', text: 'done' }).cid);
    await first.saved();

    expect((await Outbox.open(store, newId)).waiting()).toEqual([]);
  });

  it('ignores an acknowledgement it does not know', async () => {
    const outbox = await Outbox.open(memory(), newId);
    outbox.add({ kind: 'ai-send', text: 'a' });
    outbox.ack('nope');

    expect(outbox.waiting()).toHaveLength(1);
  });

  it('starts empty from a damaged store', async () => {
    const store = memory();
    store.held = '{oops';

    expect((await Outbox.open(store, newId)).waiting()).toEqual([]);
  });
});
