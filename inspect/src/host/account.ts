import { closeSync, mkdirSync, openSync, readFileSync, rmSync, statSync, watch, writeFileSync, writeSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { CLOUD_BASE } from './cloud-api';
import { feegaHome } from './feega-home';

export type Account = { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email: string } };

export type AccountStore = {
  read: () => Promise<Account | null>;
  write: (account: Account) => Promise<unknown>;
  clear: () => Promise<unknown>;
  subscribe?: (onChange: () => void) => () => void;
};

const CLI_SESSION = join('.config', 'feega', 'session.json');
const SECONDS_PER_HOUR = 3600;
const MS_PER_SECOND = 1000;
const RENEW_MARGIN_S = 60;
const REFRESH_PATH = '/api/v1/cli/refresh';
const SAFETY_POLL_MS = 5000;
const SETTLING_POLL_MS = 200;
const SETTLING_MS = 3000;
const HTTP_SERVER_ERROR = 500;
const WEB_URL_VAR = 'FEEGA_WEB_URL';
const LOCK_WAIT_MS = 25;
const LOCK_EMPTY_MS = 1_000;
const LOCK_LIMIT_MS = 20_000;

export type Renew = (refreshToken: string) => Promise<Account | null>;

type Lock = <T>(run: () => Promise<T>) => Promise<T>;

type Stamp = { read: () => string; bump: () => string };

const passthrough: Lock = (run) => run();

const idleStamp: Stamp = { read: () => '', bump: () => '' };

const GENERATION_SUFFIX = '.generation';

const generationStamp = (sessionPath: string): Stamp => {
  const file = `${sessionPath}${GENERATION_SUFFIX}`;

  const read = (): string => {
    try {
      return readFileSync(file, 'utf8');
    } catch {
      return '';
    }
  };

  return {
    read,
    bump: () => {
      const next = String((Number(read()) || 0) + 1);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, next);

      return next;
    }
  };
};

const secondsNow = () => Math.floor(Date.now() / MS_PER_SECOND);

export const cliSessionPath = (home: string = feegaHome()) => join(home, CLI_SESSION);

function claimsOf(token: unknown): { sub?: string; email?: string } | null {
  const payload = typeof token === 'string' ? token.split('.')[1] : undefined;
  if (!payload) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export function accountOfBody(body: Record<string, unknown>): Account | null {
  const claims = claimsOf(body.access_token);
  if (!claims?.sub || !claims.email || typeof body.refresh_token !== 'string') {
    return null;
  }
  const expires = Number(body.expires_at) || Math.floor(Date.now() / 1000) + SECONDS_PER_HOUR;
  return { access_token: body.access_token as string, refresh_token: body.refresh_token, expires_at: expires, user: { id: claims.sub, email: claims.email } };
}

export function readAccountFile(path: string): Account | null {
  try {
    const stored = JSON.parse(readFileSync(path, 'utf8')) as Account;

    return stored.refresh_token && stored.user?.email ? stored : null;
  } catch {
    return null;
  }
}

export function writeAccountFile(path: string, account: Account): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(account, null, 2), { mode: 0o600 });
}

export function adoptLegacyAccount(legacy: Account | null, sharedPath: string, remove: () => void): void {
  if (!legacy?.refresh_token || !legacy.user?.email) {
    return;
  }

  if (!readAccountFile(sharedPath)) {
    writeAccountFile(sharedPath, legacy);
  }
  remove();
}

const processAlive = (pid: number): boolean => {
  if (!pid) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
};

const lockAbandoned = (lockPath: string): boolean => {
  try {
    const text = readFileSync(lockPath, 'utf8');
    if (!text) {
      return Date.now() - statSync(lockPath).mtimeMs > LOCK_EMPTY_MS;
    }

    return !processAlive(Number(text));
  } catch {
    return false;
  }
};

const fileLock =
  (lockPath: string): Lock =>
  async (run) => {
    const started = Date.now();
    mkdirSync(dirname(lockPath), { recursive: true });

    for (;;) {
      let fd: number;
      try {
        fd = openSync(lockPath, 'wx');
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== 'EEXIST') {
          throw error;
        }
        if (lockAbandoned(lockPath)) {
          rmSync(lockPath, { force: true });
          continue;
        }
        if (Date.now() - started > LOCK_LIMIT_MS) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, LOCK_WAIT_MS));
        continue;
      }

      try {
        writeSync(fd, String(process.pid));
        return await run();
      } finally {
        closeSync(fd);
        rmSync(lockPath, { force: true });
      }
    }
  };

const due = (account: Account | null, now: number): account is Account => account !== null && account.expires_at <= now + RENEW_MARGIN_S;

export async function accountToken(store: AccountStore, nowSeconds: number = Math.floor(Date.now() / MS_PER_SECOND)): Promise<string | null> {
  const account = await store.read();

  return account && account.expires_at > nowSeconds ? account.access_token : null;
}

export function renewing(store: AccountStore, renew: Renew, now: () => number = secondsNow, lock: Lock = passthrough, stamp: Stamp = idleStamp): AccountStore {
  let pending: Promise<Account | null> | null = null;

  const refresh = (): Promise<Account | null> =>
    lock(async () => {
      const current = await store.read();
      if (!due(current, now())) {
        return current;
      }

      const seen = stamp.read();
      const renewed = await renew(current.refresh_token).catch(() => current);
      if (stamp.read() !== seen) {
        return store.read();
      }

      const latest = await store.read();
      if (!latest || latest.refresh_token !== current.refresh_token) {
        return latest;
      }
      if (!renewed) {
        await store.clear();
        return null;
      }
      if (renewed !== current) {
        await store.write(renewed);
      }

      return renewed;
    }).catch(() => store.read());

  async function read(): Promise<Account | null> {
    const account = await store.read();
    if (!due(account, now())) {
      return account;
    }

    pending ??= refresh().finally(() => {
      pending = null;
    });

    return pending;
  }

  return { ...store, read };
}

export function liveAccount(env: NodeJS.ProcessEnv = process.env, path: string = cliSessionPath()): AccountStore {
  const store = fileAccountStore(path);
  const lock = fileLock(`${path}.lock`);
  const stamp = generationStamp(path);
  const account = renewing(store, renewAt(env[WEB_URL_VAR] ?? CLOUD_BASE), secondsNow, lock, stamp);

  return {
    ...account,
    write: async (next) => {
      stamp.bump();
      await store.write(next);
    },
    clear: async () => {
      const mine = stamp.bump();
      await store.clear();
      await lock(async () => {
        if (stamp.read() !== mine) {
          return;
        }
        await store.clear();
      }).catch(() => undefined);
    }
  };
}

export const EXTENSION_ACCOUNT_KEY = 'feegaInspect.account';

export type SecretRead = {
  get: (key: string) => PromiseLike<string | undefined>;
  delete: (key: string) => PromiseLike<unknown>;
};

const accountFromSecret = (raw: string): Account | null => {
  try {
    const account = JSON.parse(raw) as Account;

    return account?.refresh_token && account.user?.email ? account : null;
  } catch {
    return null;
  }
};

const adoptSecret = async (secrets: SecretRead, path: string): Promise<void> => {
  const raw = await secrets.get(EXTENSION_ACCOUNT_KEY);
  if (typeof raw !== 'string') {
    return;
  }

  adoptLegacyAccount(accountFromSecret(raw), path, () => undefined);
  await secrets.delete(EXTENSION_ACCOUNT_KEY);
};

export function extensionAccount(secrets: SecretRead, env: NodeJS.ProcessEnv = process.env, path: string = cliSessionPath()): AccountStore {
  const shared = liveAccount(env, path);
  const migrated = adoptSecret(secrets, path);

  return {
    read: () => migrated.then(() => shared.read()),
    write: (account) => migrated.then(() => shared.write(account)),
    clear: () => migrated.then(() => shared.clear()),
    subscribe: (onChange) => shared.subscribe?.(onChange) ?? (() => undefined)
  };
}

export const renewAt =
  (base: string): Renew =>
  async (refreshToken) => {
    const reply = await fetch(`${base}${REFRESH_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refresh_token: refreshToken }) });
    if (reply.status >= HTTP_SERVER_ERROR) {
      throw new Error(`refresh failed: ${reply.status}`);
    }

    return reply.ok ? accountOfBody((await reply.json()) as Record<string, unknown>) : null;
  };

export const memoryAccountStore = (): AccountStore => {
  let held: Account | null = null;
  return { read: async () => held, write: async (account) => void (held = account), clear: async () => void (held = null) };
};

const fingerprint = (path: string): string | null => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
};

export const fileAccountStore = (path: string = cliSessionPath()): AccountStore => {
  const listeners = new Set<() => void>();
  let watching: { close: () => void } | null = null;

  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const subscribe = (onChange: () => void) => {
    listeners.add(onChange);
    if (!watching) {
      let seen = fingerprint(path);
      const check = () => {
        const now = fingerprint(path);
        if (now === seen) {
          return;
        }

        seen = now;
        notify();
      };
      const timer = setInterval(check, SAFETY_POLL_MS);
      timer.unref();
      const settling = setInterval(check, SETTLING_POLL_MS);
      settling.unref();
      const settled = setTimeout(() => clearInterval(settling), SETTLING_MS);
      settled.unref();
      const file = basename(path);
      const folder = (() => {
        try {
          mkdirSync(dirname(path), { recursive: true });
          const handle = watch(dirname(path), { persistent: false }, (_event, name) => (name === null || String(name) === file) && check());
          handle.on('error', () => undefined);

          return handle;
        } catch {
          return null;
        }
      })();
      check();
      watching = { close: () => (clearInterval(timer), clearInterval(settling), clearTimeout(settled), folder?.close()) };
    }

    return () => {
      listeners.delete(onChange);
      if (listeners.size === 0 && watching) {
        watching.close();
        watching = null;
      }
    };
  };

  return {
    read: async () => readAccountFile(path),
    write: async (account) => writeAccountFile(path, account),
    clear: async () => rmSync(path, { force: true }),
    subscribe
  };
};
