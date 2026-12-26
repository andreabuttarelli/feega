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
