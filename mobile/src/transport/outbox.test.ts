import { describe, expect, it } from 'vitest';
import { Outbox, type OutboxStore } from './outbox';

const memory = (): OutboxStore & { held: string | null } => {
  const store = { held: null as string | null, load: async () => store.held, save: async (text: string) => void (store.held = text) };

  return store;
};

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

  it('keeps the pictures of a message across a restart', async () => {
    const store = memory();
    const first = await Outbox.open(store, newId);
    first.add({ kind: 'ai-send', text: 'plain', images: [] });
    const withPictures = first.add({ kind: 'ai-send', text: 'look', images: [{ mimeType: 'image/jpeg', data: 'AAAA' }] });
    await first.saved();
    const second = await Outbox.open(store, newId);

    expect(second.waiting()).toEqual([{ cid: expect.any(String), message: { kind: 'ai-send', text: 'plain', images: [] } }, withPictures]);
    expect(store.held).toContain('AAAA');
  });

  it('forgets the pictures once the message goes out', async () => {
    const store = memory();
    const outbox = await Outbox.open(store, newId);
    const entry = outbox.add({ kind: 'ai-send', text: 'look', images: [{ mimeType: 'image/jpeg', data: 'AAAA' }] });
    await outbox.saved();
    outbox.ack(entry.cid);
    await outbox.saved();

    expect(store.held).not.toContain('AAAA');
    expect((await Outbox.open(store, newId)).waiting()).toEqual([]);
  });

  it('keeps the text when the pictures cannot be saved', async () => {
    const store = memory();
    const save = store.save;
    store.save = async (text) => {
      if (text.includes('AAAA')) {
        throw new Error('too big');
      }
      await save(text);
    };
    const outbox = await Outbox.open(store, newId);
    outbox.add({ kind: 'ai-send', text: 'look', images: [{ mimeType: 'image/jpeg', data: 'AAAA' }] });
    await outbox.saved();
    const restarted = await Outbox.open(store, newId);

    expect(restarted.waiting().map((entry) => entry.message)).toEqual([{ kind: 'ai-send', text: 'look', images: [] }]);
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
