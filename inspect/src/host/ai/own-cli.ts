import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync, statSync } from 'node:fs';
import { delimiter, join } from 'node:path';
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

const cache = new Map<string, OwnCli | null>();

const probe = (path: string): OwnCli | null => {
  const { mtimeMs, size } = statSync(path);
  const stamp = `${path}:${mtimeMs}:${size}`;
  if (cache.has(stamp)) {
    return cache.get(stamp) ?? null;
  }
  let found: OwnCli | null = null;
  try {
    const printed = execFileSync(path, ['--version'], { timeout: VERSION_TIMEOUT_MS, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const version = parseVersion(printed);
    found = version ? { path, version: version.join('.') } : null;
  } catch {
    found = null;
  }
  cache.set(stamp, found);

  return found;
};

export const findOwnCli = (spec: OwnCliSpec, dirs: string[]): OwnCli | null => {
  const extensions = process.platform === 'win32' ? WINDOWS_EXTENSIONS : [''];
  for (const dir of dirs) {
    for (const extension of extensions) {
      const candidate = join(dir, spec.binary + extension);
      if (existsSync(candidate)) {
        return probe(realpathSync(candidate));
      }
    }
  }

  return null;
};

export const pathDirs = (path: string | undefined): string[] => (path ?? '').split(delimiter).filter(Boolean);
