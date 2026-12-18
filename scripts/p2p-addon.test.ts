import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { packagesFor, stageAddon, TARGETS, tarEntries } from './p2p-addon.mjs';

const octal = (value: number, width: number) => value.toString(8).padStart(width - 1, '0') + '\0';

function tarOf(files: Record<string, string>): Buffer {
  const blocks: Buffer[] = [];
  for (const [name, content] of Object.entries(files)) {
    const header = Buffer.alloc(512);
    header.write(name, 0);
    header.write(octal(0o644, 8), 100);
    header.write(octal(content.length, 12), 124);
    header.write('        ', 148);
    header.write('0', 156);
    header.write('ustar\0', 257);
    const sum = header.reduce((total, byte) => total + byte, 0);
    header.write(octal(sum, 7) + ' ', 148);
    blocks.push(header, Buffer.from(content), Buffer.alloc((512 - (content.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return Buffer.concat(blocks);
}

const tgzOf = (files: Record<string, string>) => gzipSync(tarOf(files));
const integrityOf = (bytes: Buffer) => `sha512-${createHash('sha512').update(bytes).digest('base64')}`;

const lockOf = (tarballs: Record<string, Buffer>) => ({
  packages: Object.fromEntries(
    Object.entries(tarballs).map(([name, bytes]) => [`node_modules/${name}`, { version: '1.0.0', resolved: `https://registry/${name}.tgz`, integrity: integrityOf(bytes) }])
  )
});

describe('targets', () => {
  it('cover the six desktop platforms and the extension ones', () => {
    for (const target of ['darwin-arm64', 'darwin-x64', 'win32-x64', 'win32-arm64', 'linux-x64', 'linux-arm64', 'alpine-x64', 'alpine-arm64']) {
      expect(TARGETS).toHaveProperty(target);
    }
  });

  it('pick the binary package of the platform', () => {
    expect(packagesFor('darwin-arm64')).toEqual(['node-datachannel', 'detect-libc', '@node-datachannel/darwin-arm64']);
    expect(packagesFor('win32-arm64').at(-1)).toBe('@node-datachannel/win32-arm64-msvc');
    expect(packagesFor('linux-x64').at(-1)).toBe('@node-datachannel/linux-x64-gnu');
    expect(packagesFor('alpine-arm64').at(-1)).toBe('@node-datachannel/linux-arm64-musl');
  });

  it('refuse a target nobody ships', () => {
    expect(() => packagesFor('freebsd-x64')).toThrow(/freebsd-x64/);
  });
});

describe('tarEntries', () => {
  it('lists files without the package prefix', () => {
    const entries = tarEntries(tgzOf({ 'package/a.txt': 'one', 'package/dist/b.txt': 'two' }));
    expect(entries.map((entry: { path: string; data: Buffer }) => [entry.path, entry.data.toString()])).toEqual([['a.txt', 'one'], ['dist/b.txt', 'two']]);
  });
});

describe('stageAddon', () => {
  const bytes: Record<string, Buffer> = {
    'node-datachannel': tgzOf({ 'package/package.json': '{}', 'package/dist/cjs/index.cjs': 'x', 'package/CMakeLists.txt': 'no', 'package/src/big.cpp': 'no' }),
    'detect-libc': tgzOf({ 'package/package.json': '{}', 'package/lib/detect-libc.js': 'y' }),
    '@node-datachannel/darwin-arm64': tgzOf({ 'package/package.json': '{}', 'package/node_datachannel.node': 'bin' })
  };
  const lock = lockOf(bytes);
  const download = async (url: string) => bytes[url.replace('https://registry/', '').replace('.tgz', '')];

  it('writes a node_modules tree with only what the runtime loads', async () => {
    const dest = await mkdtemp(join(tmpdir(), 'p2p-'));
    await stageAddon({ target: 'darwin-arm64', lock, dest, download });

    expect(await readFile(join(dest, 'node_modules/@node-datachannel/darwin-arm64/node_datachannel.node'), 'utf8')).toBe('bin');
    expect(await readFile(join(dest, 'node_modules/node-datachannel/dist/cjs/index.cjs'), 'utf8')).toBe('x');
    expect(await readdir(join(dest, 'node_modules/node-datachannel'))).not.toContain('CMakeLists.txt');
    expect(await readdir(join(dest, 'node_modules/node-datachannel'))).not.toContain('src');
  });

  it('rejects a tarball that does not match the lockfile', async () => {
    const dest = await mkdtemp(join(tmpdir(), 'p2p-'));
    const tampered = async () => tgzOf({ 'package/package.json': 'evil' });

    await expect(stageAddon({ target: 'darwin-arm64', lock, dest, download: tampered })).rejects.toThrow(/integrity/);
    expect(await readdir(dest)).toEqual([]);
  });
});
