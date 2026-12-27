import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const { fetchNpm } = createRequire(import.meta.url)('./npm-windows.cjs');

describe('npm on a Windows computer without Node', () => {
  let dir = '';
  let server: Server;
  let url = '';

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'feega-npm-'));
    await mkdir(join(dir, 'package'));
    await writeFile(join(dir, 'package', 'marker'), 'npm');
    execFileSync('tar', ['-czf', 'npm.tgz', 'package'], { cwd: dir });
    server = createServer(async (_, response) => response.end(await readFile(join(dir, 'npm.tgz'))));
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/npm.tgz`;
  });

  afterEach(async () => {
    server.close();
    await rm(dir, { recursive: true, force: true });
  });

  it('keeps the download whose digest it was built with', async () => {
    const sum = createHash('sha512').update(await readFile(join(dir, 'npm.tgz'))).digest('hex');

    await fetchNpm({ url, sum, kept: join(dir, 'kept') });

    expect(existsSync(join(dir, 'kept', 'marker'))).toBe(true);
  });

  it('keeps nothing of a download that differs', async () => {
    await expect(fetchNpm({ url, sum: '0'.repeat(128), kept: join(dir, 'kept') })).rejects.toThrow('damaged');

    expect(existsSync(join(dir, 'kept'))).toBe(false);
  });
});
