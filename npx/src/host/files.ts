import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { hostKeyPair, isHostPublicKey, type HostKeyPair } from '../../../packages/share-protocol/src/host-proof';

export type HostConfig = {
  id: string;
  name: string;
  web: string;
  relay: string;
  roots: string[];
  caps: { agents: boolean; terminal: boolean };
  selfHosted?: true;
  allowUnsealed?: true;
};

const DIR = '.feega';
const KEY_FILE = 'host-key.json';
const CONFIG_FILE = 'host.json';
const REVOKED_FILE = 'host-revoked.json';
const PRIVATE_FILE = 0o600;
const PRIVATE_DIR = 0o700;

const isConfig = (value: unknown): value is HostConfig => {
  const config = value as Partial<HostConfig> | null;

  return typeof config?.id === 'string' && typeof config.name === 'string' && typeof config.web === 'string' && typeof config.relay === 'string' && Array.isArray(config.roots) && typeof config.caps?.agents === 'boolean' && typeof config.caps.terminal === 'boolean';
};

const jsonAt = async (path: string): Promise<unknown> => {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return null;
  }
};

export type HostFiles = {
  key: () => Promise<HostKeyPair>;
  read: () => Promise<HostConfig | null>;
  write: (config: HostConfig) => Promise<void>;
  forget: () => Promise<void>;
  forbid: () => Promise<void>;
  forbidden: () => Promise<boolean>;
};

export function hostFiles(home: string): HostFiles {
  const dir = join(home, DIR);
  const keyPath = join(dir, KEY_FILE);
  const configPath = join(dir, CONFIG_FILE);
  const revokedPath = join(dir, REVOKED_FILE);

  const save = async (path: string, value: unknown) => {
    await mkdir(dir, { recursive: true, mode: PRIVATE_DIR });
    await writeFile(path, JSON.stringify(value, null, 2), { mode: PRIVATE_FILE });
  };

  return {
    key: async () => {
      const kept = (await jsonAt(keyPath)) as Partial<HostKeyPair> | null;
      if (isHostPublicKey(kept?.publicKey) && typeof kept?.privateKey === 'string') {
        return { publicKey: kept.publicKey, privateKey: kept.privateKey };
      }

      const made = await hostKeyPair();
      await save(keyPath, made);

      return made;
    },
    read: async () => {
      const kept = await jsonAt(configPath);

      return isConfig(kept) ? kept : null;
    },
    write: async (config) => {
      await rm(revokedPath, { force: true });
      await save(configPath, config);
    },
    forget: async () => {
      await rm(keyPath, { force: true });
      await rm(configPath, { force: true });
    },
    forbid: () => save(revokedPath, {}),
    forbidden: async () => (await jsonAt(revokedPath)) !== null
  };
}
