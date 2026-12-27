import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { GETTING, Trouble, getNode, nodeBin, siteNode, type Release } from './own-node';

const VERSION = 'v26.0.0';
const DEAD_PID = '999999';
const BUN_FAILURE = "SyntaxError: Export named 'Dispatcher1Wrapper' not found in module 'undici'.";

let archive: Buffer;
let server: Server | null = null;
let asked = 0;

const fakeNode = (bin: string, version = VERSION) => {
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'node'), `#!/bin/sh\necho ${version}\n`);
  chmodSync(join(bin, 'node'), 0o755);
};

const homeOf = () => join(mkdtempSync(join(tmpdir(), 'feega-own-node-')), 'node');

async function served(answer: (reply: ServerResponse) => void = (reply) => void reply.end(archive)): Promise<Release> {
  asked = 0;
  server = createServer((_, reply) => (asked++, answer(reply)));
  await new Promise<void>((done) => server?.listen(0, '127.0.0.1', done));

  return { version: VERSION, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/node`, sum: createHash('sha256').update(archive).digest('hex'), bytes: archive.length };
}

beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), 'feega-node-archive-'));
  fakeNode(join(dir, 'node-x/bin'));
  execFileSync('/usr/bin/tar', ['-czf', join(dir, 'node.tar.gz'), '-C', dir, 'node-x']);
  archive = readFileSync(join(dir, 'node.tar.gz'));
});

afterEach(() => void server?.closeAllConnections());

describe.skipIf(process.platform !== 'darwin')('getting Node', () => {
  it('puts a checked Node in place and leaves nothing else', async () => {
    const home = homeOf();
    const bin = await getNode({ home, release: await served() });

    expect(execFileSync(join(bin, 'node'), { encoding: 'utf8' }).trim()).toBe(VERSION);
    expect(readdirSync(home)).toEqual([VERSION]);
  });

  it('never keeps a file with the wrong sum', async () => {
    const home = homeOf();
    const release = { ...(await served()), sum: '0'.repeat(64) };

    await expect(getNode({ home, release })).rejects.toMatchObject({ trouble: Trouble.Damaged });
    expect(readdirSync(home)).toEqual([]);
  });

  it('never keeps a download that was cut, and gets it the next time', async () => {
    const home = homeOf();
    const cut = await served((reply) => (reply.writeHead(200, { 'content-length': archive.length }), reply.write(archive.subarray(0, 40), () => reply.destroy())));

    await expect(getNode({ home, release: cut })).rejects.toMatchObject({ trouble: Trouble.Cut });
    expect(readdirSync(home)).toEqual([]);
    await getNode({ home, release: await served() });
    expect(readdirSync(home)).toEqual([VERSION]);
  });

  it('says it is offline when nobody answers', async () => {
    const release = { ...(await served()), url: 'http://127.0.0.1:1/node' };

    await expect(getNode({ home: homeOf(), release })).rejects.toMatchObject({ trouble: Trouble.Offline });
  });

  it('downloads once when two ask together', async () => {
    const home = homeOf();
    const release = await served((reply) => void setTimeout(() => reply.end(archive), 100));
    const bins = await Promise.all([getNode({ home, release }), getNode({ home, release })]);

    expect(new Set(bins).size).toBe(1);
    expect(asked).toBe(1);
  });

  it('takes over at once from an app that closed during the download', async () => {
    const home = homeOf();
    mkdirSync(join(home, GETTING), { recursive: true });
    writeFileSync(join(home, GETTING, 'pid'), DEAD_PID);
    writeFileSync(join(home, GETTING, 'node.tar.xz'), 'half');
    await getNode({ home, release: await served() });

    expect(readdirSync(home)).toEqual([VERSION]);
  });

  it('downloads nothing when the person turns out to have Node', async () => {
    const home = homeOf();
    const release = await served();

    expect(await getNode({ home, release, decide: async () => '/theirs/bin' })).toBe('/theirs/bin');
    expect(asked).toBe(0);
  });
});

describe('a site on the stand-in', () => {
  const release: Release = { version: VERSION, url: '', sum: '', bytes: 1 };

  it('waits for Node only after Bun refused it, then runs on it', async () => {
    const home = homeOf();
    const env = { PATH: '/usr/bin' };
    const site = siteNode({ home, release, env, get: async () => (fakeNode(join(home, VERSION, 'bin')), '') });

    expect(await site.ready(() => undefined)).toBeNull();
    expect(nodeBin(home, release)).toBeNull();
    expect(site.heard('ready in 300 ms')).toBe(false);
    expect(site.heard(BUN_FAILURE)).toBe(true);
    expect(site.heard(BUN_FAILURE)).toBe(false);
    expect(await site.ready(() => undefined)).toBeNull();
    expect(env.PATH).toBe(`${join(home, VERSION, 'bin')}:/usr/bin`);
    expect(site.heard(BUN_FAILURE)).toBe(false);
  });

  it('says so when Node cannot be had, and starts again once it is there', async () => {
    const home = homeOf();
    const site = siteNode({ home, release, env: {}, get: async () => Promise.reject(new Error('offline')) });
    await site.ready(() => undefined);
    site.heard(BUN_FAILURE);

    expect(await site.ready(() => undefined)).toEqual({ refused: 'Feega could not download Node.' });
    const again = new Promise<void>((done) => site.later(done));
    fakeNode(join(home, VERSION, 'bin'));
    await again;
    expect(await site.ready(() => undefined)).toBeNull();
  });

  it('does nothing outside the desktop app', async () => {
    const site = siteNode({ env: {}, release });
    await site.ready(() => undefined);

    expect(site.heard(BUN_FAILURE)).toBe(false);
  });
});
