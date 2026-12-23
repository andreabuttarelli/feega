import { mkdtempSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { bindable, fileOrigins, originPorts } from './preview-origin';

const FIRST = 41_300;
const COUNT = 20;
const held: Server[] = [];

afterEach(() => held.splice(0).forEach((server) => server.close()));

const bookFile = () => join(mkdtempSync(join(tmpdir(), 'origins-')), 'ports.json');

function ports(path: string, lines: string[] = []) {
  return originPorts({ book: fileOrigins(path), free: bindable, log: (line) => lines.push(line), first: FIRST, count: COUNT, retries: 0, wait: async () => undefined });
}

async function occupy(port: number) {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  held.push(server);
}

describe('the port a project shows its preview on', () => {
  it('is the same when the same project starts twice', async () => {
    const path = bookFile();
    const first = await ports(path).portFor('/work/shop');
    const again = await ports(path).portFor('/work/shop');

    expect(again).toBe(first);
  });

  it('ignores an address remembered outside the range', async () => {
    const path = bookFile();
    const OLD_RANGE_PORT = 5500;
    await fileOrigins(path).write({ '/work/shop': OLD_RANGE_PORT });

    const port = await ports(path).portFor('/work/shop');

    expect(port).toBeGreaterThanOrEqual(FIRST);
    expect(port).toBeLessThan(FIRST + COUNT);
    expect((await fileOrigins(path).read())['/work/shop']).toBe(port);
  });

  it('differs for two projects open at once', async () => {
    const book = ports(bookFile());
    const shop = await book.portFor('/work/shop');
    await occupy(shop!);

    expect(await book.portFor('/work/blog')).not.toBe(shop);
  });

  it('is never lent to another project while its owner is closed', async () => {
    const path = bookFile();
    const shop = await ports(path).portFor('/work/shop');
    const blog = await ports(path).portFor('/work/blog');
    const docs = await ports(path).portFor('/work/docs');

    expect(new Set([shop, blog, docs]).size).toBe(3);
  });

  it('falls back when another program holds it, and says so', async () => {
    const path = bookFile();
    const lines: string[] = [];
    const mine = await ports(path).portFor('/work/shop');
    await occupy(mine!);
    const other = await ports(path, lines).portFor('/work/blog');
    held.pop()!.close();
    await occupy(mine!);
    const fallback = await ports(path, lines).portFor('/work/shop');

    expect(other).not.toBe(mine);
    expect(fallback).not.toBe(mine);
    expect(fallback).not.toBe(other);
    expect(lines.join('\n')).toContain(`port ${mine} is taken by another program`);
  });

  it('keeps the remembered port for the next run after a fallback', async () => {
    const path = bookFile();
    const mine = await ports(path).portFor('/work/shop');
    await occupy(mine!);
    await ports(path).portFor('/work/shop');
    held.pop()!.close();

    expect(await ports(path).portFor('/work/shop')).toBe(mine);
  });

  it('is random when the whole range is reserved', async () => {
    const path = bookFile();
    const book = ports(path);
    for (let i = 0; i < COUNT; i++) {
      await book.portFor(`/work/app-${i}`);
    }

    expect(await book.portFor('/work/one-more')).toBeNull();
  });
});
