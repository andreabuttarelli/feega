import { chromium, devices, webkit, type Browser, type BrowserContext, type Page } from 'playwright';
import { join } from 'node:path';
import type { Cookie } from './person';
import { Port, SHOTS, urlOf } from './paths';

export enum Device {
  Desktop = 'desktop',
  Phone = 'phone'
}

export type Visit = { page: Page; context: BrowserContext; close: () => Promise<void> };

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const SAMPLE_MS = 500;
const EDITOR_TIMEOUT_MS = 240_000;
const EDITOR_URL = new RegExp(`\\.localhost:${Port.Relay}`);
const LAYERS = 'Layers';
const SETTLE_MS = 6000;

export type Bar = { at: number; value: number; label: string };

export type Opening = { bars: Bar[]; seconds: number };

const launched = new Map<Device, Promise<Browser>>();

const browserOf = (device: Device): Promise<Browser> => {
  const existing = launched.get(device);
  if (existing) {
    return existing;
  }
  const started = (device === Device.Phone ? webkit : chromium).launch();
  launched.set(device, started);

  return started;
};

export async function visit(device: Device, cookies: Cookie[]): Promise<Visit> {
  const browser = await browserOf(device);
  const options = device === Device.Phone ? { ...devices['iPhone 13'], viewport: PHONE, hasTouch: true } : { viewport: DESKTOP };
  const context = await browser.newContext(options);
  await context.addCookies(cookies);
  const page = await context.newPage();

  return { page, context, close: () => context.close() };
}

export const closeBrowsers = async (): Promise<void> => {
  await Promise.all([...launched.values()].map(async (pending) => (await pending).close().catch(() => undefined)));
  launched.clear();
};

export const projectPageUrl = (projectId: string): string => `${urlOf(Port.App)}/app/sandbox/${projectId}`;

export const inEditor = (page: Page): boolean => EDITOR_URL.test(page.url());

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function sampleBar(page: Page, startedMs: number): Promise<Bar | null> {
  const bar = page.getByTestId('boot-bar');
  if (!(await bar.count().catch(() => 0))) {
    return null;
  }

  const value = Number((await bar.getAttribute('aria-valuenow', { timeout: 500 }).catch(() => '0')) ?? 0);
  const label = (await page.getByTestId('boot-phase').innerText({ timeout: 500 }).catch(() => '')).trim();

  return { at: Date.now() - startedMs, value, label };
}

export async function watchOpening(page: Page, projectId: string): Promise<Opening> {
  const startedMs = Date.now();
  await page.goto(projectPageUrl(projectId));
  const bars: Bar[] = [];
  while (!inEditor(page) && Date.now() - startedMs < EDITOR_TIMEOUT_MS) {
    const bar = await sampleBar(page, startedMs);
    bar && bars.push(bar);
    const failed = await page.getByText(/could not start|try again/i).count().catch(() => 0);
    if (failed) {
      throw new Error(`the page says it could not start: ${(await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 240)}`);
    }
    await sleep(SAMPLE_MS);
  }
  if (!inEditor(page)) {
    throw new Error(`no editor after ${EDITOR_TIMEOUT_MS / 1000} s, page shows: ${(await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 240)}`);
  }

  return { bars, seconds: (Date.now() - startedMs) / 1000 };
}

export async function editorReady(page: Page): Promise<void> {
  await page.getByText(LAYERS).first().waitFor({ timeout: EDITOR_TIMEOUT_MS });
  await page.getByRole('button', { name: /not now/i }).click({ timeout: 3000 }).catch(() => undefined);
  await sleep(SETTLE_MS);
}

export const livePage = (page: Page) => page.frames().filter((frame) => frame !== page.mainFrame() && frame.url().includes(`localhost:${Port.Relay}`))[0];

export async function shot(page: Page, name: string): Promise<string> {
  const path = join(SHOTS, `${name}.png`);
  await page.screenshot({ path });

  return path;
}

export async function skipIntro(page: Page): Promise<void> {
  await page.getByText(/^skip$/i).first().click({ timeout: 1500 }).catch(() => undefined);
  await page.getByRole('button', { name: /necessary|reject|decline/i }).first().click({ timeout: 1500 }).catch(() => undefined);
}

export async function editHeading(page: Page, text: string): Promise<void> {
  const heading = livePage(page).locator('h1').first();
  const box = await heading.boundingBox({ timeout: 30_000 });
  if (!box) {
    throw new Error('the heading of the live page has no box');
  }

  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.click(x, y);
  await sleep(600);
  await page.mouse.dblclick(x, y);
  await sleep(800);
  await page.keyboard.press('Meta+a');
  await page.keyboard.type(text);
  await page.keyboard.press('Escape');
}
