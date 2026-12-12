import { access } from 'node:fs/promises';
import { join } from 'node:path';

import { Browser } from '../../messages';

export { Browser };

type Profile = { label: string; folder: string; service: string | null };

const SUPPORT_DIR = 'Library/Application Support';
const PROFILE = 'Default';
const COOKIE_FILES = ['Network/Cookies', 'Cookies'];

export const BROWSERS: Record<Browser, Profile> = {
  [Browser.Chrome]: { label: 'Chrome', folder: 'Google/Chrome', service: 'Chrome Safe Storage' },
  [Browser.Safari]: { label: 'Safari', folder: '', service: null },
  [Browser.Brave]: { label: 'Brave', folder: 'BraveSoftware/Brave-Browser', service: 'Brave Safe Storage' },
  [Browser.Edge]: { label: 'Edge', folder: 'Microsoft Edge', service: 'Microsoft Edge Safe Storage' },
  [Browser.Arc]: { label: 'Arc', folder: 'Arc/User Data', service: 'Arc Safe Storage' }
};

const exists = (path: string) => access(path).then(() => true, () => false);

export const safariFile = (home: string) => join(home, 'Library/Containers/com.apple.Safari/Data/Library/Cookies/Cookies.binarycookies');

export async function cookieFile(home: string, browser: Browser): Promise<string | null> {
  const candidates = COOKIE_FILES.map((file) => join(home, SUPPORT_DIR, BROWSERS[browser].folder, PROFILE, file));
  for (const candidate of candidates) {
    if (await exists(candidate)) {
      return candidate;
    }
  }

  return null;
}

const SAFARI_APP = 'Safari.app';
const APPLICATIONS = '/Applications';

async function present(browser: Browser, home: string, apps: string): Promise<boolean> {
  return browser === Browser.Safari ? exists(join(apps, SAFARI_APP)) : (await cookieFile(home, browser)) !== null;
}

export async function installedBrowsers(home: string, apps = APPLICATIONS): Promise<Browser[]> {
  const all = Object.values(Browser) as Browser[];
  const found = await Promise.all(all.map(async (browser) => ((await present(browser, home, apps)) ? browser : null)));

  return found.filter((browser): browser is Browser => browser !== null);
}
