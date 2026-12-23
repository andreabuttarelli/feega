import { readFile } from 'node:fs/promises';
import type { AccountStore } from './account';

export const CREDENTIAL_VAR = 'FEEGA_MACHINE_CREDENTIAL';

const MS_PER_SECOND = 1000;

type Env = Record<string, string | undefined>;

export const machineCredential = (env: Env, nowMs: () => number = Date.now) => async (): Promise<string | null> => {
  const path = env[CREDENTIAL_VAR];
  if (!path) {
    return null;
  }

  try {
    const { token, expires_at: expiresAt } = JSON.parse(await readFile(path, 'utf8')) as { token?: unknown; expires_at?: unknown };

    return typeof token === 'string' && typeof expiresAt === 'number' && expiresAt > nowMs() / MS_PER_SECOND ? token : null;
  } catch {
    return null;
  }
};

const MACHINE_USER = { id: 'cloud-machine', email: '' };

export const machineAccountStore = (env: Env, nowMs: () => number = Date.now): AccountStore => {
  const credential = machineCredential(env, nowMs);

  return {
    read: async () => {
      const token = await credential();

      return token ? { access_token: token, refresh_token: '', expires_at: Math.floor(nowMs() / MS_PER_SECOND) + 1, user: MACHINE_USER } : null;
    },
    write: async () => undefined,
    clear: async () => undefined
  };
};
