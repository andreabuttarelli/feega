import { describe, expect, it } from 'vitest';
import { hasPairedPhone, openBook, type BookStorage } from './device-book';

const memory = (): BookStorage & { text: string | null } => {
  const held = { text: null as string | null, read: () => held.text, write: (text: string) => void (held.text = text) };

  return held;
};

let n = 0;
const ports = { now: () => 1000, random: () => `id-${++n}` };

describe('the device book', () => {
  it('keeps a paired phone across a restart', async () => {
    const storage = memory();
    const first = await openBook(storage, ports);
    const device = first.add({ name: 'Ada iPhone', publicKey: 'pk' });
    const second = await openBook(storage, ports);

    expect(second.find(device.id)).toMatchObject({ name: 'Ada iPhone', publicKey: 'pk', lastUsedAt: null });
    expect(second.hostId).toBe(first.hostId);
    expect(second.hostKey.publicKey).toBe(first.hostKey.publicKey);
  });

  it('forgets a removed phone for good and says so', async () => {
    const storage = memory();
    const book = await openBook(storage, ports);
    const device = book.add({ name: 'x', publicKey: 'pk' });
    const removed: string[] = [];
    book.onRemoved((id) => removed.push(id));
    book.remove(device.id);

    expect(removed).toEqual([device.id]);
    expect(book.find(device.id)).toBeNull();
    expect((await openBook(storage, ports)).find(device.id)).toBeNull();
  });

  it('records the last use', async () => {
    const book = await openBook(memory(), ports);
    const device = book.add({ name: 'x', publicKey: 'pk' });
    book.touch(device.id);

    expect(book.find(device.id)?.lastUsedAt).toBe(1000);
  });

  it('knows a delivered message id, also after a restart', async () => {
    const storage = memory();
    const book = await openBook(storage, ports);
    const device = book.add({ name: 'x', publicKey: 'pk' });

    expect(book.firstDelivery(device.id, 'm1')).toBe(true);
    expect(book.firstDelivery(device.id, 'm1')).toBe(false);
    expect((await openBook(storage, ports)).firstDelivery(device.id, 'm1')).toBe(false);
  });

  it('keeps only the latest delivered ids', async () => {
    const book = await openBook(memory(), ports);
    const device = book.add({ name: 'x', publicKey: 'pk' });
    for (let i = 0; i < 400; i++) {
      book.firstDelivery(device.id, `m${i}`);
    }

    expect(book.firstDelivery(device.id, 'm399')).toBe(false);
    expect(book.firstDelivery(device.id, 'm0')).toBe(true);
  });

  it('survives a damaged file by starting empty', async () => {
    const storage = memory();
    storage.text = '{not json';

    expect((await openBook(storage, ports)).devices()).toEqual([]);
  });
});

describe('hasPairedPhone', () => {
  it('is false for a missing or empty book', async () => {
    const storage = memory();

    expect(hasPairedPhone(storage)).toBe(false);

    await openBook(storage, ports);

    expect(hasPairedPhone(storage)).toBe(false);
  });

  it('is true once a phone is paired and false after it is removed', async () => {
    const storage = memory();
    const book = await openBook(storage, ports);
    const device = book.add({ name: 'Ada iPhone', publicKey: 'pk' });

    expect(hasPairedPhone(storage)).toBe(true);

    book.remove(device.id);

    expect(hasPairedPhone(storage)).toBe(false);
  });
});
