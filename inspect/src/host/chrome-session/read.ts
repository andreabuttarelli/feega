import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Browser, BROWSERS, cookieFile, safariFile } from './browsers';
import { safariCookies } from './binarycookies';
import { cookiesOf, type Cookie } from './cookies';

export enum Problem {
  NoCookies = 'no-cookies',
  KeychainRefused = 'keychain-refused',
  NoneForApp = 'none-for-app',
  FullDiskAccess = 'full-disk-access'
}

export type SignIn = { cookies: Cookie[] } | { problem: Problem };

export type Password = (service: string) => Promise<string | null>;

export type ReadAsk = { home: string; browser: Browser; hostname: string; password: Password };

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

async function chromiumSignIn({ home, browser, hostname, password }: ReadAsk): Promise<SignIn> {
  const file = await cookieFile(home, browser);
  const service = BROWSERS[browser].service;
  if (!file || service === null) {
    return { problem: Problem.NoCookies };
  }
  const secret = await password(service);
  if (secret === null) {
    return { problem: Problem.KeychainRefused };
  }
  try {
    return found(cookiesOf(await copiedBytes(file), secret, { hostname }));
  } catch (error) {
    return { problem: DENIED.has(codeOf(error)) ? Problem.FullDiskAccess : Problem.NoCookies };
  }
}

export const readSignIn = (ask: ReadAsk): Promise<SignIn> => (ask.browser === Browser.Safari ? safariSignIn(ask.home, ask.hostname) : chromiumSignIn(ask));
