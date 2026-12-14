import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Browser } from '../../messages';
import { defaultProfile } from './firefox';

export { Browser };

export enum Kind {
  Chromium = 'chromium',
  Safari = 'safari',
  Firefox = 'firefox'
}

type Store = { kind: Kind.Chromium; folder: string; profile: string; service: string } | { kind: Kind.Safari } | { kind: Kind.Firefox; folder: string };

type Entry = { label: string; app: string; bundle: string; store: Store };

const SUPPORT_DIR = 'Library/Application Support';
const DEFAULT_PROFILE = 'Default';
const COOKIE_FILES = ['Network/Cookies', 'Cookies'];
const SYSTEM_APPS = '/Applications';
const USER_APPS = 'Applications';
const PROFILES_INI = 'profiles.ini';
const FIREFOX_COOKIES = 'cookies.sqlite';
const LOCAL_STATE = 'Local State';

const chromium = (folder: string, service: string, profile = DEFAULT_PROFILE): Store => ({ kind: Kind.Chromium, folder, profile, service });

export const BROWSERS: Record<Browser, Entry> = {
  [Browser.Chrome]: { label: 'Chrome', app: 'Google Chrome', bundle: 'com.google.chrome', store: chromium('Google/Chrome', 'Chrome Safe Storage') },
  [Browser.Safari]: { label: 'Safari', app: 'Safari', bundle: 'com.apple.safari', store: { kind: Kind.Safari } },
  [Browser.Firefox]: { label: 'Firefox', app: 'Firefox', bundle: 'org.mozilla.firefox', store: { kind: Kind.Firefox, folder: 'Firefox' } },
  [Browser.Brave]: { label: 'Brave', app: 'Brave Browser', bundle: 'com.brave.browser', store: chromium('BraveSoftware/Brave-Browser', 'Brave Safe Storage') },
  [Browser.Edge]: { label: 'Edge', app: 'Microsoft Edge', bundle: 'com.microsoft.edgemac', store: chromium('Microsoft Edge', 'Microsoft Edge Safe Storage') },
  [Browser.Arc]: { label: 'Arc', app: 'Arc', bundle: 'company.thebrowser.browser', store: chromium('Arc/User Data', 'Arc Safe Storage') },
  [Browser.Opera]: { label: 'Opera', app: 'Opera', bundle: 'com.operasoftware.opera', store: chromium('com.operasoftware.Opera', 'Opera Safe Storage', '') },
  [Browser.Vivaldi]: { label: 'Vivaldi', app: 'Vivaldi', bundle: 'com.vivaldi.vivaldi', store: chromium('Vivaldi', 'Vivaldi Safe Storage') },
  [Browser.Chromium]: { label: 'Chromium', app: 'Chromium', bundle: 'org.chromium.chromium', store: chromium('Chromium', 'Chromium Safe Storage') }
};

export function keychainService(browser: Browser): string | null {
  const { store } = BROWSERS[browser];

  return store.kind === Kind.Chromium ? store.service : null;
}

export const browserOfBundle = (bundle: string): Browser | null => (Object.values(Browser) as Browser[]).find((browser) => BROWSERS[browser].bundle === bundle.toLowerCase()) ?? null;

const exists = (path: string) => access(path).then(() => true, () => false);

export const safariFile = (home: string) => join(home, 'Library/Containers/com.apple.Safari/Data/Library/Cookies/Cookies.binarycookies');

async function lastUsedProfile(folder: string): Promise<string | null> {
  const state = await readFile(join(folder, LOCAL_STATE), 'utf8').catch(() => null);
  if (state === null) {
    return null;
  }
  try {
    const used = (JSON.parse(state) as { profile?: { last_used?: unknown } }).profile?.last_used;

    return typeof used === 'string' && used ? used : null;
  } catch {
    return null;
  }
}

export async function cookieFile(home: string, browser: Browser): Promise<string | null> {
  const { store } = BROWSERS[browser];
  if (store.kind !== Kind.Chromium) {
    return null;
  }
  const folder = join(home, SUPPORT_DIR, store.folder);
  const profile = (await lastUsedProfile(folder)) ?? store.profile;
  const candidates = COOKIE_FILES.map((file) => join(folder, profile, file));
  for (const candidate of candidates) {
    if (await exists(candidate)) {
      return candidate;
    }
  }

  return null;
}

export async function firefoxFile(home: string): Promise<string | null> {
  const store = BROWSERS[Browser.Firefox].store;
  if (store.kind !== Kind.Firefox) {
    return null;
  }
  const folder = join(home, SUPPORT_DIR, store.folder);
  const ini = await readFile(join(folder, PROFILES_INI), 'utf8').catch(() => null);
  const profile = ini === null ? null : defaultProfile(ini);
  if (profile === null) {
    return null;
  }
  const file = join(folder, profile, FIREFOX_COOKIES);

  return (await exists(file)) ? file : null;
}

export const appDirsOf = (home: string): string[] => [SYSTEM_APPS, join(home, USER_APPS)];

async function appPresent(browser: Browser, dirs: string[]): Promise<boolean> {
  const checks = await Promise.all(dirs.map((dir) => exists(join(dir, `${BROWSERS[browser].app}.app`))));

  return checks.some(Boolean);
}

const STORE_PRESENT: Record<Kind, (home: string, browser: Browser) => Promise<boolean>> = {
  [Kind.Chromium]: async (home, browser) => (await cookieFile(home, browser)) !== null,
  [Kind.Safari]: async () => true,
  [Kind.Firefox]: async (home) => (await firefoxFile(home)) !== null
};

async function present(browser: Browser, home: string, dirs: string[]): Promise<boolean> {
  return (await appPresent(browser, dirs)) && STORE_PRESENT[BROWSERS[browser].store.kind](home, browser);
}

export async function installedBrowsers(home: string, dirs = appDirsOf(home)): Promise<Browser[]> {
  const all = Object.values(Browser) as Browser[];
  const found = await Promise.all(all.map(async (browser) => ((await present(browser, home, dirs)) ? browser : null)));

  return found.filter((browser): browser is Browser => browser !== null);
}
