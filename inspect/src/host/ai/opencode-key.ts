import { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { isOpenCodeProvider, OPENCODE_PROVIDERS } from '../../opencode-providers';

export type OpenCodeKeyStore = {
  connected: () => string[];
  latest: () => string | null;
  write: (provider: string, key: string) => boolean;
  clear: (provider?: string) => boolean;
};

const API_TYPE = 'api';
const FILE_MODE = 0o600;
const FOLDER = 'opencode';
const FILE = 'auth.json';
const XDG_DATA_HOME = 'XDG_DATA_HOME';
const DEFAULT_SHARE = join('.local', 'share');

const dataDirOf = (env: NodeJS.ProcessEnv): string => env[XDG_DATA_HOME] || (env.HOME ? join(env.HOME, DEFAULT_SHARE) : '');

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const hasApiKey = (entry: unknown): boolean => isRecord(entry) && entry.type === API_TYPE && typeof entry.key === 'string' && entry.key !== '';

const parsed = (text: string): Record<string, unknown> | null => {
  try {
    const value: unknown = JSON.parse(text);

    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
};

const missing = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === 'ENOENT';

let tempCount = 0;

const save = (path: string, entries: Record<string, unknown>): boolean => {
  const temp = `${path}.${process.pid}.${++tempCount}.tmp`;
  try {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(temp, JSON.stringify(entries), { encoding: 'utf8', mode: FILE_MODE });
    chmodSync(temp, FILE_MODE);
    renameSync(temp, path);

    return true;
  } catch {
    try {
      rmSync(temp, { force: true });
    } catch {
      return false;
    }

    return false;
  }
};

export const opencodeKeyPath = (env: NodeJS.ProcessEnv = process.env): string => {
  const dir = dataDirOf(env) || join(homedir(), DEFAULT_SHARE);

  return join(dir, FOLDER, FILE);
};

export function fileOpenCodeKeyStore(path: string): OpenCodeKeyStore {
  return {
    connected: () => {
      try {
        const entries = parsed(readFileSync(path, 'utf8'));
        if (!entries) {
          return [];
        }

        return OPENCODE_PROVIDERS.filter((provider) => hasApiKey(entries[provider.id])).map((provider) => provider.id);
      } catch {
        return [];
      }
    },
    latest: () => {
      try {
        const entries = parsed(readFileSync(path, 'utf8')) ?? {};

        return Object.keys(entries).findLast((id) => isOpenCodeProvider(id) && hasApiKey(entries[id])) ?? null;
      } catch {
        return null;
      }
    },
    write: (provider: string, key: string) => {
      if (!isOpenCodeProvider(provider)) {
        return false;
      }
      let entries: Record<string, unknown> = {};
      try {
        const existing = parsed(readFileSync(path, 'utf8'));
        if (!existing) {
          return false;
        }
        entries = existing;
      } catch (error) {
        if (!missing(error)) {
          return false;
        }
      }
      delete entries[provider];
      entries[provider] = { type: API_TYPE, key };

      return save(path, entries);
    },
    clear: (provider?: string) => {
      if (provider !== undefined && !isOpenCodeProvider(provider)) {
        return false;
      }
      let text: string;
      try {
        text = readFileSync(path, 'utf8');
      } catch (error) {
        return missing(error);
      }
      const entries = parsed(text);
      if (!entries) {
        return false;
      }
      const targets = provider !== undefined ? [provider] : OPENCODE_PROVIDERS.map((item) => item.id);
      let changed = false;
      for (const id of targets) {
        if (id in entries) {
          delete entries[id];
          changed = true;
        }
      }
      if (!changed) {
        return true;
      }

      return save(path, entries);
    }
  };
}

export const envOpenCodeKeyStore = (env: NodeJS.ProcessEnv): OpenCodeKeyStore | null => {
  const dir = dataDirOf(env);

  return dir === '' ? null : fileOpenCodeKeyStore(join(dir, FOLDER, FILE));
};
