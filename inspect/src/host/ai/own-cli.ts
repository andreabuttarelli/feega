import { execFile, execFileSync } from 'node:child_process';
import { existsSync, realpathSync, statSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { promisify } from 'node:util';
import { atLeast, parseVersion } from './versions';

const VERSION_TIMEOUT_MS = 5_000;
const WINDOWS_EXTENSIONS = ['.exe', '.cmd', ''];

export type OwnCliSpec = { binary: string; env: string; minimum: string; bundled: string };

export type OwnCli = { path: string; version: string };

export const badKey = (cli: OwnCli): string => `${cli.path}@${cli.version}`;

export const usableOwn = (cli: OwnCli | null, spec: OwnCliSpec, bad: string[]): OwnCli | null => {
  if (cli === null || !atLeast(cli.version, spec.minimum) || !atLeast(cli.version, spec.bundled) || bad.includes(badKey(cli))) {
    return null;
  }

  return cli;
};

const BUSY = 'ETXTBSY';
const BUSY_RETRIES = 5;
const BUSY_WAIT_MS = 40;

const printedBy = (path: string): string | null => {
  for (let attempt = 0; attempt <= BUSY_RETRIES; attempt++) {
    try {
      return execFileSync(path, ['--version'], { timeout: VERSION_TIMEOUT_MS, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== BUSY) {
        return null;
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, BUSY_WAIT_MS);
    }
  }

  return null;
};

const cache = new Map<string, OwnCli | null>();

const stampOf = (path: string): string => {
  const { mtimeMs, size } = statSync(path);

  return `${path}:${mtimeMs}:${size}`;
};

const remember = (path: string, printed: string | null): OwnCli | null => {
  const version = printed === null ? null : parseVersion(printed);
  const found: OwnCli | null = version ? { path, version: version.join('.') } : null;
  cache.set(stampOf(path), found);

  return found;
};

const probe = (path: string): OwnCli | null => {
  const stamp = stampOf(path);

  return cache.has(stamp) ? (cache.get(stamp) ?? null) : remember(path, printedBy(path));
};

const located = (spec: OwnCliSpec, dirs: string[]): string | null => {
  const extensions = process.platform === 'win32' ? WINDOWS_EXTENSIONS : [''];
  for (const dir of dirs) {
    for (const extension of extensions) {
      const candidate = join(dir, spec.binary + extension);
      if (existsSync(candidate)) {
        return realpathSync(candidate);
      }
    }
  }

  return null;
};

export const findOwnCli = (spec: OwnCliSpec, dirs: string[]): OwnCli | null => {
  const path = located(spec, dirs);

  return path === null ? null : probe(path);
};

export const primeOwnCli = async (spec: OwnCliSpec, dirs: string[]): Promise<void> => {
  const path = located(spec, dirs);
  if (path === null || cache.has(stampOf(path))) {
    return;
  }
  const printed = await promisify(execFile)(path, ['--version'], { timeout: VERSION_TIMEOUT_MS }).then(({ stdout }) => stdout, () => null);
  if (printed !== null) {
    remember(path, printed);
  }
};

export const pathDirs = (path: string | undefined): string[] => (path ?? '').split(delimiter).filter(Boolean);
