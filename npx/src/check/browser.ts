import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { linkStatuses } from '../../../packages/source-map/src/site-check.js';
import { bridgeRules, LIMITS, type CheckReport } from '../../../inspect/src/webview/site-issues';
import { errorItemsOf, PageEvent, type PageEntry } from './errors';
import { SCREENS, type Probe, type Screen, type Statuses } from './run';

export const NO_PLAYWRIGHT = 'Install playwright: npm i -D playwright && npx playwright install chromium';

const CHECK_SCRIPT = 'check-page.js';
const SETTLE_MS = 300;
const FAILED_STATUS = 400;

type PlaywrightPage = {
  on: (event: string, handler: (arg: any) => void) => void;
  goto: (url: string, options: { waitUntil: string }) => Promise<unknown>;
  addScriptTag: (options: { content: string }) => Promise<unknown>;
  waitForTimeout: (ms: number) => Promise<void>;
  evaluate: (fn: (rules: unknown) => unknown, arg: unknown) => Promise<unknown>;
};
type PlaywrightBrowser = { newPage: (options: { viewport: { width: number; height: number } }) => Promise<PlaywrightPage & { close: () => Promise<void> }>; close: () => Promise<void> };
type Playwright = { chromium: { launch: () => Promise<PlaywrightBrowser> } };

const importFrom = (cwd: string) => async (name: string): Promise<Playwright> => {
  const loaded = await import(pathToFileURL(createRequire(join(cwd, 'package.json')).resolve(name)).href);

  return loaded.chromium ? loaded : loaded.default;
};

export async function loadPlaywright(cwd: string, load: (name: string) => Promise<Playwright> = importFrom(cwd)): Promise<Playwright> {
  try {
    return await load('playwright');
  } catch {
    throw new Error(NO_PLAYWRIGHT);
  }
}

function watch(page: PlaywrightPage): PageEntry[] {
  const entries: PageEntry[] = [];
  page.on('pageerror', (error) => entries.push({ type: PageEvent.PageError, text: error.message }));
  page.on('console', (message) => message.type() === 'error' && entries.push({ type: PageEvent.Console, text: message.text() }));
  page.on('response', (response) => response.status() >= FAILED_STATUS && entries.push({ type: PageEvent.Request, text: `${response.request().method()} ${response.url()}`, status: response.status() }));

  return entries;
}

export type OpenProbe = { probe: Probe; close: () => Promise<void> };

export async function openProbe(playwright: Playwright, distDir: string): Promise<OpenProbe> {
  const browser = await playwright.chromium.launch();
  const script = readFileSync(join(distDir, CHECK_SCRIPT), 'utf8');

  const look = async (url: string, screen: Screen): Promise<CheckReport> => {
    const page = await browser.newPage({ viewport: SCREENS[screen], acceptDownloads: false });
    const entries = watch(page);
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(SETTLE_MS);
    await page.addScriptTag({ content: script });
    const report = (await page.evaluate((rules) => (window as any).__feegaCheck(window, rules, []), bridgeRules())) as CheckReport;
    await page.close();

    return { ...report, errors: errorItemsOf(entries) };
  };

  return { probe: { look }, close: () => browser.close() };
}

export const fetchStatuses = (base: string, fetchFn: typeof fetch = fetch): Statuses => (paths) =>
  linkStatuses(paths, { fetchFn: (path: string, init: RequestInit) => fetchFn(new URL(path, base), init), concurrency: LIMITS.linkConcurrency });
