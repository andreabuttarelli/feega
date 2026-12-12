import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Problem } from '../../messages';
import { Browser, BROWSERS, cookieFile, firefoxFile, Kind, safariFile } from './browsers';
import { firefoxCookies } from './firefox';
import { applyWal } from './wal';
import { safariCookies } from './binarycookies';
import { decryptedCookies, keyFromPassword, type Cookie } from './cookies';

export { Problem };

export type SignIn = { cookies: Cookie[] } | { problem: Problem };

export type Password = (service: string) => Promise<string | null>;

export type KeyCache = { get: (service: string) => Promise<string | null>; set: (service: string, key: string) => Promise<unknown>; drop: (service: string) => Promise<unknown> };

export type ReadAsk = { home: string; browser: Browser; hostname: string; password: Password; keys?: KeyCache };

async function copiedBytes(file: string): Promise<Uint8Array> {
  const dir = await mkdtemp(join(tmpdir(), 'feega-cookies-'));
  const copy = join(dir, 'Cookies');
  try {
    await copyFile(file, copy);
    return new Uint8Array(await readFile(copy));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const DENIED = new Set(['EPERM', 'EACCES']);
const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';

const found = (cookies: Cookie[]): SignIn => (cookies.length > 0 ? { cookies } : { problem: Problem.NoneForApp });

async function safariSignIn(home: string, hostname: string): Promise<SignIn> {
  try {
    return found(safariCookies(await readFile(safariFile(home)), { hostname }));
  } catch (error) {
    const code = codeOf(error);

    return { problem: DENIED.has(code) ? Problem.FullDiskAccess : Problem.NoCookies };
  }
}

async function chromiumSignIn({ home, browser, hostname, password, keys }: ReadAsk): Promise<SignIn> {
  const file = await cookieFile(home, browser);
  const { store } = BROWSERS[browser];
  if (!file || store.kind !== Kind.Chromium) {
    return { problem: Problem.NoCookies };
  }
  try {
    const db = await copiedBytes(file);
    const cached = await keys?.get(store.service);
    if (cached) {
      const read = decryptedCookies(db, Buffer.from(cached, 'hex'), { hostname });
      if (read.cookies.length > 0 || read.failed === 0) {
        return found(read.cookies);
      }
      await keys?.drop(store.service);
    }
    const secret = await password(store.service);
    if (secret === null) {
      return { problem: Problem.KeychainRefused };
    }
    const key = keyFromPassword(secret);
    const read = decryptedCookies(db, key, { hostname });
    if (read.cookies.length > 0) {
      await keys?.set(store.service, key.toString('hex'));
    }

    return found(read.cookies);
  } catch (error) {
    return { problem: DENIED.has(codeOf(error)) ? Problem.FullDiskAccess : Problem.NoCookies };
  }
}

async function firefoxSignIn({ home, hostname }: ReadAsk): Promise<SignIn> {
  const file = await firefoxFile(home);
  if (!file) {
    return { problem: Problem.NoCookies };
  }
  try {
    const wal = await copiedBytes(`${file}-wal`).catch(() => null);

    return found(firefoxCookies(applyWal(await copiedBytes(file), wal), { hostname }));
  } catch (error) {
    return { problem: DENIED.has(codeOf(error)) ? Problem.FullDiskAccess : Problem.NoCookies };
  }
}

const READERS: Record<Kind, (ask: ReadAsk) => Promise<SignIn>> = {
  [Kind.Chromium]: chromiumSignIn,
  [Kind.Safari]: (ask) => safariSignIn(ask.home, ask.hostname),
  [Kind.Firefox]: firefoxSignIn
};

export const readSignIn = (ask: ReadAsk): Promise<SignIn> => READERS[BROWSERS[ask.browser].store.kind](ask);
