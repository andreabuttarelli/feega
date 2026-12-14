import { BROWSERS, Kind, installedBrowsers } from './browsers';
import { defaultBrowser } from './default-browser';
import { Browser } from '../../messages';

const CHROMIUM_FIRST = (Object.values(Browser) as Browser[]).filter((browser) => BROWSERS[browser].store.kind === Kind.Chromium);

export function signInBrowserOf(fallback: Browser | null, installed: Browser[]): Browser | null {
  if (fallback !== null && fallback !== Browser.Safari) {
    return fallback;
  }

  return CHROMIUM_FIRST.find((browser) => installed.includes(browser)) ?? fallback;
}

export async function signInBrowser(home: string): Promise<Browser | null> {
  return signInBrowserOf(await defaultBrowser(home), await installedBrowsers(home));
}

export const appOf = (browser: Browser): string => BROWSERS[browser].app;
