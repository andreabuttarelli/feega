import { existsSync, mkdtempSync, readdirSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { imageStore } from './image-store';

const bytes = (...values: number[]) => Buffer.from(values).toString('base64');
const picture = (data: string, mimeType = 'image/png') => ({ mimeType, data });
const hashOf = (data: string) => createHash('sha256').update(Buffer.from(data, 'base64')).digest('hex');
const MB = 1024 * 1024;

const setup = (maxBytes = 200 * MB) => {
  const dir = join(mkdtempSync(join(tmpdir(), 'feega-images-')), 'images');
  return { dir, store: imageStore({ dir, maxBytes }), files: () => (existsSync(dir) ? readdirSync(dir).sort() : []) };
};

const age = (dir: string, name: string, secondsAgo: number) => {
  const at = new Date(Date.now() - secondsAgo * 1000);
  utimesSync(join(dir, name), at, at);
};

describe('the chat image store', () => {
  it('saves an image under its content hash and returns a reference without the data', async () => {
    const { store, files } = setup();
    const data = bytes(1, 2, 3);

    const [ref] = await store.save([picture(data)]);

    expect(ref).toEqual({ hash: hashOf(data), mimeType: 'image/png' });
    expect(files()).toEqual([`${hashOf(data)}.png`]);
  });

  it('stores the same image once', async () => {
    const { store, files } = setup();
    const data = bytes(9, 9, 9);

    const first = await store.save([picture(data)]);
    const second = await store.save([picture(data), picture(data)]);

    expect(second).toEqual([first[0], first[0]]);
    expect(files()).toHaveLength(1);
  });

  it('gives back the picture for a reference', async () => {
    const { store } = setup();
    const data = bytes(7, 7);
    const [ref] = await store.save([picture(data, 'image/jpeg')]);

    expect(await store.read(ref!)).toEqual({ mimeType: 'image/jpeg', data });
  });

  it('reads nothing for an image that is gone or a hash that is not one', async () => {
    const { store } = setup();

    expect(await store.read({ hash: hashOf(bytes(1)), mimeType: 'image/png' })).toBeNull();
    expect(await store.read({ hash: '../../etc/passwd', mimeType: 'image/png' })).toBeNull();
    expect(await store.read({ hash: hashOf(bytes(1)), mimeType: 'text/html' })).toBeNull();
  });

  it('releases the images nothing references any more and keeps the rest', async () => {
    const { store, files } = setup();
    const [kept, dropped] = await store.save([picture(bytes(1)), picture(bytes(2))]);

    await store.release([kept!]);

    expect(files()).toEqual([`${kept!.hash}.png`]);
    expect(await store.read(dropped!)).toBeNull();
  });

  it('keeps the total under the cap, dropping the oldest unreferenced image first', async () => {
    const { store, dir, files } = setup(10);
    const [old, mid, fresh] = await store.save([picture(bytes(1, 1, 1, 1)), picture(bytes(2, 2, 2, 2)), picture(bytes(3, 3, 3, 3))]);
    age(dir, `${old!.hash}.png`, 300);
    age(dir, `${mid!.hash}.png`, 200);
    age(dir, `${fresh!.hash}.png`, 100);

    await store.trim([fresh!]);

    expect(files()).toEqual([`${mid!.hash}.png`, `${fresh!.hash}.png`].sort());
  });

  it('drops an old referenced image only when unreferenced ones are not enough', async () => {
    const { store, dir, files } = setup(5);
    const [old, fresh] = await store.save([picture(bytes(1, 1, 1, 1)), picture(bytes(2, 2, 2, 2))]);
    age(dir, `${old!.hash}.png`, 300);
    age(dir, `${fresh!.hash}.png`, 100);

    await store.trim([old!, fresh!]);

    expect(files()).toEqual([`${fresh!.hash}.png`]);
  });
});
