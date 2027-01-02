import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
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

  it('cuts a phone off here when another project removes it', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'feega-book-')), 'phones.json');
    const here = await openBook(fileStorage(path));
    const phone = here.add({ name: 'Ada iPhone', publicKey: 'key' });
    const kept = here.add({ name: 'Spare', publicKey: 'other' });
    const cut: string[] = [];
    here.onRemoved((id) => cut.push(id));

    const there = await openBook(fileStorage(path));
    there.remove(phone.id);

    await vi.waitFor(() => expect(cut).toEqual([phone.id]), { timeout: 5000 });
    expect(here.find(kept.id)).not.toBeNull();
  }, 10_000);
});

describe('a known phone', () => {
  const ids = (): BookPorts => {
    let made = 0;

    return { now: () => 1, random: () => `id-${++made}` };
  };

  it('is still there after another project opens, moves the port and everything restarts', async () => {
    const storage = memory();
    const made = ids();
    const home = await openBook(storage, made);
    const phone = home.add({ name: 'iPhone', publicKey: 'key' });

    const project = await openBook(storage, made);
    project.setPort(4000);
    home.touch(phone.id);

    expect((await openBook(storage, made)).devices().map((device) => device.id)).toEqual([phone.id]);
  });

  it('is not lost by a read that fails', async () => {
    const storage = memory();
    (await openBook(storage, ids())).add({ name: 'iPhone', publicKey: 'key' });
    const before = storage.read();

    await openBook({ ...storage, read: () => { throw new Error('EMFILE'); } }, ids());
    await openBook({ ...storage, read: () => '{"hostId":' }, ids());

    expect(storage.read()).toBe(before);
  });

  it('is only ever written inside the lock', async () => {
    const held = memory();
    let locked = 0;
    const outside: string[] = [];
    const storage: BookStorage = {
      read: held.read,
      write: (text) => (locked ? undefined : outside.push(text), held.write(text)),
      locked: (run) => {
        locked++;
        try {
          return run();
        } finally {
          locked--;
        }
      }
    };
    const book = await openBook(storage, ids());
    const phone = book.add({ name: 'iPhone', publicKey: 'key' });
    book.touch(phone.id);
    book.setPort(1);
    book.firstDelivery(phone.id, 'm1');
    book.revoke(phone.id);

    expect(outside).toEqual([]);
  });

  it('removed by the person stays removed after a restart', async () => {
    const storage = memory();
    const book = await openBook(storage, ids());
    book.revoke(book.add({ name: 'iPhone', publicKey: 'key' }).id);

    const after = await openBook(storage, ids());

    expect(after.isRevoked('key')).toBe(true);
    expect(after.devices()).toEqual([]);
  });

  it('two writers of one file take turns', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'phone-book-')), 'phone-pairing.json');
    const first = fileStorage(path);

    first.locked!(() => first.locked!(() => first.write('{}')));

    expect(fileStorage(path).locked!(() => fileStorage(path).read())).toBe('{}');
  });
});

describe('a removal that lands while the phone is joining', () => {
  const ids = (): BookPorts => {
    let made = 0;

    return { now: () => 1, random: () => `id-${++made}` };
  };
  const racing = async (meanwhile: () => void) => {
    const held = memory();
    let pending: (() => void) | null = null;
    const storage: BookStorage = {
      read: held.read,
      write: held.write,
      locked: (run) => {
        const first = pending;
        pending = null;
        first?.();

        return run();
      }
    };

    return { held, book: await openBook(storage, ids()), arm: () => (pending = meanwhile) };
  };

  it('keeps the removed phone out', async () => {
    let other: Awaited<ReturnType<typeof openBook>>;
    let id = '';
    const { held, book, arm } = await racing(() => other.revoke(id));
    id = book.add({ name: 'iPhone', publicKey: 'key' }).id;
    other = await openBook(held, ids());
    arm();

    expect(book.join({ name: 'iPhone', publicKey: 'key' })).toBeNull();
    expect((await openBook(held, ids())).isRevoked('key')).toBe(true);
    expect((await openBook(held, ids())).devices()).toEqual([]);
  });

  it('takes a message once, also when the other engine takes it at the same moment', async () => {
    let other: Awaited<ReturnType<typeof openBook>>;
    let taken = false;
    const { held, book, arm } = await racing(() => (taken = other.firstDelivery('phone', 'm1')));
    other = await openBook(held, ids());
    arm();

    const mine = book.firstDelivery('phone', 'm1');

    expect([taken, mine]).toEqual([true, false]);
  });
});

describe('a lock another writer took over', () => {
  it('is left to that writer, with no error', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'phone-book-')), 'phone-pairing.json');
    const lock = `${path}.lock`;

    fileStorage(path).locked!(() => {
      rmSync(lock, { recursive: true });
      mkdirSync(join(lock, 'another'), { recursive: true });
    });

    expect(existsSync(join(lock, 'another'))).toBe(true);
  });
});
