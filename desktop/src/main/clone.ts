import { join } from 'node:path';

const GITHUB_URL = /^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/;

export type Cloned = { ok: true; dir: string } | { ok: false; reason: string };

export type RunGit = (args: string[]) => Promise<void>;

export const cloneTarget = (url: string, base: string): string | null => {
  const found = url.trim().match(GITHUB_URL);

  return found ? join(base, found[2]) : null;
};

export const cloneRepo = async (url: string, base: string, run: RunGit, exists: (dir: string) => boolean): Promise<Cloned> => {
  const dir = cloneTarget(url, base);
  if (!dir) {
    return { ok: false, reason: 'that is not a GitHub address' };
  }
  if (exists(dir)) {
    return { ok: true, dir };
  }
  try {
    await run(['clone', '--', url.trim(), dir]);
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : 'git could not clone it' };
  }

  return { ok: true, dir };
};
