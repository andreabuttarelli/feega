import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const ADDON = 'node-datachannel';
const LIBC_DETECTOR = 'detect-libc';
const BINARY_SCOPE = '@node-datachannel';
const LOCK_PATH = fileURLToPath(new URL('../package-lock.json', import.meta.url));

const BLOCK = 512;
const NAME_END = 100;
const SIZE_AT = 124;
const SIZE_END = 136;
const TYPE_AT = 156;
const PREFIX_AT = 345;
const PREFIX_END = 500;
const FILE_TYPES = new Set(['0', '\0']);
const PACKAGE_PREFIX = /^[^/]+\//;

export const TARGETS = {
  'darwin-arm64': 'darwin-arm64',
  'darwin-x64': 'darwin-x64',
  'win32-x64': 'win32-x64-msvc',
  'win32-arm64': 'win32-arm64-msvc',
  'linux-x64': 'linux-x64-gnu',
  'linux-arm64': 'linux-arm64-gnu',
  'alpine-x64': 'linux-x64-musl',
  'alpine-arm64': 'linux-arm64-musl'
};

const KEEP = {
  [ADDON]: (path) => path === 'package.json' || path === 'LICENSE' || path.startsWith('dist/cjs/'),
  [LIBC_DETECTOR]: () => true
};

const keeps = (name, path) => (KEEP[name] ?? (() => true))(path);

export function packagesFor(target) {
  const binary = TARGETS[target];
  if (!binary) {
    throw new Error(`No ${ADDON} build for ${target}`);
  }

  return [ADDON, LIBC_DETECTOR, `${BINARY_SCOPE}/${binary}`];
}

const textOf = (header, from, to) => header.subarray(from, to).toString('utf8').replace(/\0.*$/s, '');

export function tarEntries(tgz) {
  const tar = gunzipSync(tgz);
  const entries = [];

  for (let at = 0; at + BLOCK <= tar.length; ) {
    const header = tar.subarray(at, at + BLOCK);
    if (header.every((byte) => byte === 0)) {
      break;
    }

    const size = parseInt(textOf(header, SIZE_AT, SIZE_END).trim() || '0', 8);
    const prefix = textOf(header, PREFIX_AT, PREFIX_END);
    const name = textOf(header, 0, NAME_END);
    const type = String.fromCharCode(header[TYPE_AT]);
    const start = at + BLOCK;

    if (FILE_TYPES.has(type)) {
      entries.push({ path: (prefix ? `${prefix}/${name}` : name).replace(PACKAGE_PREFIX, ''), data: tar.subarray(start, start + size) });
    }
    at = start + Math.ceil(size / BLOCK) * BLOCK;
  }

  return entries;
}

const integrityOf = (bytes) => `sha512-${createHash('sha512').update(bytes).digest('base64')}`;

const fetchBytes = async (url) => {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }

  return Buffer.from(await response.arrayBuffer());
};

async function extract(name, lock, download) {
  const pinned = lock.packages[`node_modules/${name}`];
  if (!pinned) {
    throw new Error(`${name} is not in the lockfile`);
  }

  const bytes = await download(pinned.resolved);
  if (integrityOf(bytes) !== pinned.integrity) {
    throw new Error(`${name} fails its integrity check`);
  }

  return tarEntries(bytes).filter((entry) => keeps(name, entry.path)).map((entry) => ({ ...entry, path: join(name, entry.path) }));
}

export async function stageAddon({ target, lock, dest, download = fetchBytes }) {
  const files = (await Promise.all(packagesFor(target).map((name) => extract(name, lock, download)))).flat();

  await Promise.all([ADDON, LIBC_DETECTOR, BINARY_SCOPE].map((name) => rm(join(dest, 'node_modules', name), { recursive: true, force: true })));
  for (const file of files) {
    const out = join(dest, 'node_modules', file.path);
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, file.data);
  }
}

export const readLock = async () => JSON.parse(await readFile(LOCK_PATH, 'utf8'));

export async function stageFor({ target, dest }) {
  await stageAddon({ target, lock: await readLock(), dest });
}

const [, entry, targetArg, destArg] = process.argv;

if (entry === fileURLToPath(import.meta.url)) {
  await stageFor({ target: targetArg, dest: destArg });
}
