import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export type AccessKeys = { get: (base: string) => string | null; set: (base: string, key: string) => void; drop: (base: string) => void };

const KEYS_FILE = join('.config', 'feega', 'penpot.json');
const PRIVATE_FILE = 0o600;

export const accessKeysPath = (home: string = homedir()) => join(home, KEYS_FILE);

function keysIn(path: string): Record<string, unknown> {
  try {
    const stored: unknown = JSON.parse(readFileSync(path, 'utf8'));

    return typeof stored === 'object' && stored !== null ? { ...stored } : {};
  } catch {
    return {};
  }
}

export function fileAccessKeys(path: string = accessKeysPath()): AccessKeys {
  function save(keys: Record<string, unknown>): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(keys, null, 2), { mode: PRIVATE_FILE });
  }

  return {
    get: (base) => {
      const key = keysIn(path)[base];

      return typeof key === 'string' ? key : null;
    },
    set: (base, key) => save({ ...keysIn(path), [base]: key }),
    drop: (base) => {
      const { [base]: _dropped, ...rest } = keysIn(path);
      save(rest);
    }
  };
}
