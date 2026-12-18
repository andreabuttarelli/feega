import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fetchTo } from './voice-fetch';

const BODY = Buffer.from('ggml'.repeat(5000));
let server: Server | null = null;

const serve = async (status: number) => {
  server = createServer((_, res) => (res.writeHead(status), res.end(BODY)));
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));

  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/m.bin`;
};

afterEach(() => void server?.close());

describe('downloading the voice model', () => {
  it('writes the file and reports its size, hash and progress', async () => {
    const url = await serve(200);
    const to = join(mkdtempSync(join(tmpdir(), 'voice-')), 'nested', 'm.bin.part');
    const seen: number[] = [];
    const got = await fetchTo(url, to, (n) => void seen.push(n));

    expect(got).toEqual({ bytes: BODY.length, sha256: createHash('sha256').update(BODY).digest('hex') });
    expect(readFileSync(to).equals(BODY)).toBe(true);
    expect(seen.at(-1)).toBe(BODY.length);
  });

  it('fails on an error answer', async () => {
    const url = await serve(404);

    await expect(fetchTo(url, join(mkdtempSync(join(tmpdir(), 'voice-')), 'm.part'), () => undefined)).rejects.toThrow('404');
  });
});
