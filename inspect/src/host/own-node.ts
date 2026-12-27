import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { release as systemRelease } from 'node:os';
import { delimiter, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { plain } from './dev-output';
import type { Refused } from './dev-server';
import { NODE_NOT_GOT, nodeNeedsMacOS } from './start-problem';

export const OWN_NODE_ENV = 'FEEGA_OWN_NODE';

export type Release = { version: string; url: string; sum: string; bytes: number; macOS: string; darwin: string };

export enum Trouble {
  Offline = 'offline',
  Cut = 'cut',
  Damaged = 'damaged',
  TooOld = 'too-old'
}

export class NodeTrouble extends Error {
  constructor(readonly trouble: Trouble, why: unknown) {
    super(`${NODE_NOT_GOT} ${why instanceof Error ? why.message : why}`);
  }
}

type Say = (text: string) => void;

type Wanted = { home: string; release: Release; system?: string; asked?: boolean; say?: Say; decide?: () => Promise<string | null> };

const VERSION = 'v26.15.1';
const RUNS_ON = { macOS: '13.5', darwin: '22.6' };

const releaseOf = (target: string, sum: string, bytes: number): Release => ({ version: VERSION, url: `https://nodejs.org/dist/${VERSION}/node-${VERSION}-${target}.tar.xz`, sum, bytes, ...RUNS_ON });

export const RELEASES: Partial<Record<string, Release>> = {
  'darwin-arm64': releaseOf('darwin-arm64', '6c0bb15defe2f5ce840456c1fbb47a9e53a5783ae6a6da0014b73bb81f0d2d20', 30_760_312),
  'darwin-x64': releaseOf('darwin-x64', 'ebe87985d5839d0a8e44eadaab59b7beb8c06e5f76edd492c3f00c4859311fc9', 32_852_404)
};

export const releaseHere = () => RELEASES[`${process.platform}-${process.arch}`];

const run = promisify(execFile);
const TAR = '/usr/bin/tar';
const NOT_NEEDED = ['*/include', '*/share'].flatMap((path) => ['--exclude', path]);
export const GETTING = 'getting';
export const THEIRS = 'theirs';
const DAMAGED = 'damaged';
const ARCHIVE = 'node.tar.xz';
const PID = 'pid';
const LOOK_MS = 500;
const SILENT_MS = 60_000;
const STALL_MS = 30_000;
const GETTING_NODE = 'Getting Node ready…';
const BUN_ONLY = /Export named '[^']+' not found in module/;

export const ownBin = (home: string, { version }: Release) => join(home, version, 'bin');

const holdsNode = (bin: string) => existsSync(join(bin, 'node'));

const theirBin = (home: string): string => {
  try {
    return readFileSync(join(home, THEIRS), 'utf8');
  } catch {
    return '';
  }
};

export const nodeBin = (home: string, release: Release): string | null => [theirBin(home), ownBin(home, release)].find((bin) => bin && holdsNode(bin)) ?? null;

const tooOld = (system: string, { darwin }: Release) => system.localeCompare(darwin, undefined, { numeric: true }) < 0;

const runs = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

async function held(getting: string): Promise<boolean> {
  const pid = Number(await readFile(join(getting, PID), 'utf8').catch(() => ''));
  if (pid && !runs(pid)) {
    return false;
  }
  const touched = (await stat(join(getting, ARCHIVE)).catch(() => stat(getting).catch(() => null)))?.mtimeMs ?? 0;

  return Date.now() - touched < SILENT_MS;
}

async function claim(getting: string): Promise<boolean> {
  const mine = await mkdir(getting).then(() => true, (error: NodeJS.ErrnoException) => {
    if (error.code !== 'EEXIST') {
      throw error;
    }
    return false;
  });
  if (mine) {
    await writeFile(join(getting, PID), String(process.pid));
    return true;
  }
  if (!(await held(getting))) {
    const dead = `${getting}-${randomUUID()}`;
    await rename(getting, dead).catch(() => undefined);
    await rm(dead, { recursive: true, force: true });
  }

  return false;
}

const progress = (done: number, { bytes }: Release) => `${GETTING_NODE} ${Math.min(99, Math.floor((done / bytes) * 100))}%`;

async function download(release: Release, archive: string, say: Say): Promise<void> {
  const stall = new AbortController();
  const timer = setTimeout(() => stall.abort(), STALL_MS);
  const file = await open(archive, 'w');
  const hash = createHash('sha256');
  let done = 0;
  try {
    const reply = await fetch(release.url, { redirect: 'error', signal: stall.signal }).catch((error) => {
      throw new NodeTrouble(Trouble.Offline, error);
    });
    if (!reply.ok || !reply.body) {
      throw new NodeTrouble(Trouble.Offline, reply.status);
    }
    for await (const chunk of reply.body) {
      timer.refresh();
      done += chunk.length;
      if (done > release.bytes) {
        throw new NodeTrouble(Trouble.Damaged, 'too large');
      }
      hash.update(chunk);
      await file.writeFile(chunk);
      say(progress(done, release));
    }
  } catch (error) {
    throw error instanceof NodeTrouble ? error : new NodeTrouble(Trouble.Cut, error);
  } finally {
    clearTimeout(timer);
    await file.close();
  }

  if (done !== release.bytes) {
    throw new NodeTrouble(Trouble.Cut, `${done} of ${release.bytes} bytes`);
  }
  if (hash.digest('hex') !== release.sum) {
    throw new NodeTrouble(Trouble.Damaged, 'wrong checksum');
  }
}

async function unpack(getting: string, release: Release): Promise<string> {
  const fresh = join(getting, release.version);
  await mkdir(fresh);
  await run(TAR, ['-xJf', join(getting, ARCHIVE), '-C', fresh, '--strip-components', '1', ...NOT_NEEDED]);
  const { stdout } = await run(join(fresh, 'bin/node'), ['--version']);
  if (stdout.trim() !== release.version) {
    throw new Error(`it says ${stdout.trim()}`);
  }

  return fresh;
}

async function fetchNode(getting: string, { home, release, asked = false, say = () => undefined, system = systemRelease() }: Wanted): Promise<string> {
  const damaged = join(home, DAMAGED);
  if (tooOld(system, release)) {
    throw new NodeTrouble(Trouble.TooOld, `needs macOS ${release.macOS}`);
  }
  if (!asked && (await readFile(damaged, 'utf8').catch(() => '')) === release.sum) {
    throw new NodeTrouble(Trouble.Damaged, 'already tried');
  }
  try {
    await download(release, join(getting, ARCHIVE), say);
    const fresh = await unpack(getting, release).catch((error) => {
      throw new NodeTrouble(Trouble.Damaged, error);
    });
    await rename(fresh, join(home, release.version));
  } catch (error) {
    if (error instanceof NodeTrouble && error.trouble === Trouble.Damaged) {
      await writeFile(damaged, release.sum);
    }
    throw error;
  }

  return ownBin(home, release);
}

export async function getNode(wanted: Wanted): Promise<string> {
  const { home, release, say, decide = async () => null } = wanted;
  const getting = join(home, GETTING);
  await mkdir(home, { recursive: true });

  for (let bin = nodeBin(home, release); ; bin = nodeBin(home, release)) {
    if (bin) {
      return bin;
    }
    if (await claim(getting)) {
      try {
        return nodeBin(home, release) ?? (await decide()) ?? (await fetchNode(getting, wanted));
      } finally {
        await rm(getting, { recursive: true, force: true });
      }
    }
    const { size } = await stat(join(getting, ARCHIVE)).catch(() => ({ size: 0 }));
    say?.(progress(size, release));
    await sleep(LOOK_MS);
  }
}

type SiteNode = { home?: string; release?: Release; env?: NodeJS.ProcessEnv; get?: typeof getNode };

export function siteNode({ env = process.env, home = env[OWN_NODE_ENV], release = releaseHere(), get = getNode }: SiteNode = {}) {
  let standIn = false;
  let wanted = false;
  let asked = false;
  let watch: NodeJS.Timeout | undefined;

  const look = () => {
    const bin = home && release ? nodeBin(home, release) : null;
    const path = env.PATH ?? '';
    standIn = Boolean(home && release) && !bin;
    if (bin && !path.split(delimiter).includes(bin)) {
      env.PATH = `${bin}${delimiter}${path}`;
    }
  };

  return {
    heard: (line: string): boolean => {
      if (!standIn || wanted || !BUN_ONLY.test(plain(line))) {
        return false;
      }
      wanted = true;

      return true;
    },
    ready: async (say: Say): Promise<Refused | null> => {
      clearInterval(watch);
      look();
      if (!home || !release || !standIn || !wanted) {
        return null;
      }
      say(GETTING_NODE);
      const failed = await get({ home, release, say, asked }).then(() => null, (error) => ({ refused: error instanceof NodeTrouble && error.trouble === Trouble.TooOld ? nodeNeedsMacOS(release.macOS) : NODE_NOT_GOT }));
      asked = failed !== null;
      look();
      wanted = standIn;

      return failed;
    },
    later: (then: () => void): void => {
      if (!home || !release || !standIn) {
        return;
      }
      clearInterval(watch);
      watch = setInterval(() => {
        if (nodeBin(home, release)) {
          clearInterval(watch);
          then();
        }
      }, LOOK_MS).unref();
    }
  };
}
