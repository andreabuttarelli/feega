import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileStorage, openBook, type BookPorts, type BookStorage } from './device-book';

const memory = (): BookStorage => {
  let held: string | null = null;

  return { read: () => held, write: (text) => void (held = text) };
};

const ports: BookPorts = { now: () => 1, random: () => 'host-1' };

describe('the phone book', () => {
  it('a message the computer took before it died is not taken again when the phone replays it', async () => {
    const storage = memory();
    const before = await openBook(storage, ports);
    expect(before.firstDelivery('phone-1', 'm1')).toBe(true);

    const afterRestart = await openBook(storage, ports);

    expect(afterRestart.firstDelivery('phone-1', 'm1')).toBe(false);
    expect(afterRestart.firstDelivery('phone-1', 'm2')).toBe(true);
  });
});

describe('two projects opening at the same moment', () => {
  it('never writes over the half-written file of the other', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'phone-book-')), 'phone-pairing.json');
    writeFileSync(`${path}.tmp`, 'half');

    fileStorage(path).write('{}');

    expect(readFileSync(`${path}.tmp`, 'utf8')).toBe('half');
    expect(fileStorage(path).read()).toBe('{}');
  });
});

describe('two projects open on one computer', () => {
  const pair = async () => {
    const storage = memory();
    let made = 0;
    const counted: BookPorts = { now: () => 1, random: () => `id-${++made}` };

    return [await openBook(storage, counted), await openBook(storage, counted), storage] as const;
  };

  it('keeps a phone paired in one when the other saves', async () => {
    const [first, second, storage] = await pair();
    const phone = first.add({ name: 'phone', publicKey: 'a' });

    second.setPort(5000);

    expect((await openBook(storage)).find(phone.id)).toEqual(phone);
    expect(second.find(phone.id)).toEqual(phone);
  });

  it('keeps the phones paired in both', async () => {
    const [first, second] = await pair();
    first.add({ name: 'one', publicKey: 'a' });
    second.add({ name: 'two', publicKey: 'b' });

    expect(first.devices().map((device) => device.name)).toEqual(['one', 'two']);
  });

  it('does not bring back a phone removed in the other', async () => {
    const [first, second] = await pair();
    const phone = first.add({ name: 'phone', publicKey: 'a' });
    second.touch(phone.id);
    second.remove(phone.id);

    first.touch(phone.id);
    first.firstDelivery(phone.id, 'm1');

    expect(second.find(phone.id)).toBeNull();
    expect(first.find(phone.id)).toBeNull();
  });
});
