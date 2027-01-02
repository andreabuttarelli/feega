import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { AccountStore } from './account';

export const CREDENTIAL_VAR = 'FEEGA_MACHINE_CREDENTIAL';

const MS_PER_SECOND = 1000;
const CREDENTIAL_PREFIX = 'fmc_';
const SHARE_TOKEN_VAR = 'FEEGA_SHARE_HOST_TOKEN';

const personOf = (payload: string | undefined): string | undefined => {
  try {
    const claims = payload ? (JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub?: unknown }) : null;

    return typeof claims?.sub === 'string' && claims.sub !== '' ? claims.sub : undefined;
  } catch {
    return undefined;
  }
};

export const machinePerson = (env: Env): string | undefined => {
  const path = env[CREDENTIAL_VAR];
  if (path) {
    try {
      const { token } = JSON.parse(readFileSync(path, 'utf8')) as { token?: unknown };
      const person = typeof token === 'string' && token.startsWith(CREDENTIAL_PREFIX) ? personOf(token.slice(CREDENTIAL_PREFIX.length).split('.')[0]) : undefined;
      if (person) {
        return person;
      }
    } catch {}
  }
  const share = env[SHARE_TOKEN_VAR];

  return typeof share === 'string' ? personOf(share.split('.')[1]) : undefined;
};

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
