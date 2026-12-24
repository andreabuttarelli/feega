import { chromium, devices, webkit, type Browser, type BrowserContext, type Locator, type Page } from 'playwright';
import { join } from 'node:path';
import type { Cookie } from './person';
import { Port, SHOTS, urlOf } from './paths';
import { pageReport, tracePage } from './page-trace';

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

export type Opening = { bars: Bar[]; seconds: number; startedMs: number };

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

export const withLocalhost = (cookies: Cookie[]): Cookie[] => [...cookies, ...cookies.map((cookie) => ({ ...cookie, url: `http://localhost:${Port.App}` }))];

export async function visit(device: Device, cookies: Cookie[]): Promise<Visit> {
  const browser = await browserOf(device);
  const options = device === Device.Phone ? { ...devices['iPhone 13'], viewport: PHONE, hasTouch: true } : { viewport: DESKTOP };
  const context = await browser.newContext(options);
  await context.addCookies(withLocalhost(cookies));
  const page = await context.newPage();
  tracePage(page);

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

const CLOUD_API = '/api/cloud/sandbox/';
const STATUS_SHOWN = 2;

const callsShown = (calls: string[]): string => {
  const others = calls.filter((call) => !call.includes(' status '));
  const statuses = calls.filter((call) => call.includes(' status '));

  return [...others, ...statuses.slice(0, 1), ...statuses.slice(-STATUS_SHOWN)].join(' | ') || 'none';
};

const GOTO_TIMEOUT_MS = 90_000;

export async function watchOpening(page: Page, projectId: string): Promise<Opening> {
  const startedMs = Date.now();
  const calls: string[] = [];
  page.on('response', async (response) => {
    const path = new URL(response.url()).pathname;
    path.startsWith(CLOUD_API) && calls.push(`${((Date.now() - startedMs) / 1000).toFixed(1)}s ${response.request().method()} ${path.replace(CLOUD_API, '')} ${response.status()} ${(await response.text().catch(() => '')).slice(0, 120)}`);
  });
  await page.goto(projectPageUrl(projectId), { waitUntil: 'domcontentloaded', timeout: GOTO_TIMEOUT_MS });
  const bars: Bar[] = [];
  while (!inEditor(page) && Date.now() - startedMs < EDITOR_TIMEOUT_MS) {
    const bar = await sampleBar(page, startedMs);
    bar && bars.push(bar);
    const failed = await page.getByText(/could not start/i).count().catch(() => 0);
    if (failed) {
      throw new Error(`the page says it could not start: ${(await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 240)}`);
    }
    await sleep(SAMPLE_MS);
  }
  if (!inEditor(page)) {
    throw new Error(`no editor after ${EDITOR_TIMEOUT_MS / 1000} s, page shows: ${(await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 240)}; calls: ${callsShown(calls)}; ${await pageReport(page)}`);
  }

  return { bars, seconds: (Date.now() - startedMs) / 1000, startedMs };
}

export async function editorReady(page: Page): Promise<void> {
  await page.getByText(LAYERS).first().waitFor({ timeout: EDITOR_TIMEOUT_MS });
  await page.getByRole('button', { name: /not now/i }).click({ timeout: 3000 }).catch(() => undefined);
  await sleep(SETTLE_MS);
}

const LIVE_TIMEOUT_MS = 60_000;
const LOADING_POLL_MS = 250;

export type Seen = { editorS: number; liveS: number; loadingS: number };

const liveWords = (liveS: number): string => (Number.isNaN(liveS) ? `not within ${LIVE_TIMEOUT_MS / 1000} s` : `${liveS.toFixed(0)} s`);

export const wordsOfSeen = (seen: Seen): string => `editor ${seen.editorS.toFixed(0)} s, page live ${liveWords(seen.liveS)}, loading line shown ${seen.loadingS.toFixed(1)} s`;

export async function seenAfter(page: Page, startedMs: number, ready: Locator = page.getByText(LAYERS).first()): Promise<Seen> {
  await ready.waitFor({ timeout: EDITOR_TIMEOUT_MS });
  const editorS = (Date.now() - startedMs) / 1000;
  const editorAtMs = Date.now();
  let loadingAtMs: number | null = null;
  let loadingEndMs: number | null = null;
  while (Date.now() - editorAtMs < LIVE_TIMEOUT_MS) {
    const showing = (await page.getByTestId('preview-loading').count().catch(() => 0)) > 0;
    showing && loadingAtMs === null && (loadingAtMs = Date.now());
    !showing && loadingAtMs !== null && loadingEndMs === null && (loadingEndMs = Date.now());
    const frame = livePage(page);
    const live = frame ? await frame.locator('h1').first().isVisible().catch(() => false) : false;
    if (live && !showing) {
      loadingEndMs = loadingEndMs ?? Date.now();
      return { editorS, liveS: (Date.now() - startedMs) / 1000, loadingS: loadingAtMs === null ? 0 : (loadingEndMs - loadingAtMs) / 1000 };
    }
    await sleep(LOADING_POLL_MS);
  }

  return { editorS, liveS: Number.NaN, loadingS: loadingAtMs === null ? 0 : ((loadingEndMs ?? Date.now()) - loadingAtMs) / 1000 };
}

const LIVE_FRAME_URL = /\.localhost:\d+\/(?!feega-not-found)/;

const FRAME_WAIT_MS = 60_000;
const FRAME_POLL_MS = 250;

export async function frameOf(page: Page) {
  const untilMs = Date.now() + FRAME_WAIT_MS;
  while (Date.now() < untilMs) {
    const frame = livePage(page);
    if (frame) {
      return frame;
    }
    await sleep(FRAME_POLL_MS);
  }

  throw new Error(`no live page frame in ${FRAME_WAIT_MS / 1000} s, frames: ${page.frames().map((frame) => frame.url()).join(' ')}`);
}

export const livePage = (page: Page) => page.frames().filter((frame) => frame !== page.mainFrame() && LIVE_FRAME_URL.test(frame.url()))[0];

export async function shot(page: Page, name: string): Promise<string> {
  const path = join(SHOTS, `${name}.png`);
  await page.screenshot({ path });

  return path;
}

export async function skipIntro(page: Page): Promise<void> {
  await page.getByText(/^skip$/i).first().click({ timeout: 1500 }).catch(() => undefined);
  await page.getByRole('button', { name: /necessary|reject|decline/i }).first().click({ timeout: 1500 }).catch(() => undefined);
}

const EDIT_ATTEMPTS = 3;
const EDIT_SETTLE_MS = 3000;

async function typeIntoHeading(page: Page, text: string): Promise<void> {
  const box = await (await frameOf(page)).locator('h1').first().boundingBox({ timeout: 30_000 });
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
  await sleep(EDIT_SETTLE_MS);
}

export async function editHeading(page: Page, text: string): Promise<void> {
  for (let attempt = 0; attempt < EDIT_ATTEMPTS; attempt++) {
    await typeIntoHeading(page, text).catch(() => undefined);
    const shown = (await livePage(page)?.locator('h1').first().innerText({ timeout: 5000 }).catch(() => '')) ?? '';
    if (shown === text) {
      return;
    }
    await sleep(EDIT_SETTLE_MS);
  }
}

const COLOUR_SETTLE_MS = 3000;
const WAITING_FOR_HOST = /waiting for the host to approve/i;

export type Recoloured = { computed: string; held: boolean };

export async function recolourHeading(page: Page, hex: string): Promise<Recoloured> {
  const heading = (await frameOf(page)).locator('h1').first();
  const box = await heading.boundingBox({ timeout: 30_000 });
  if (!box) {
    throw new Error('the heading of the live page has no box');
  }

  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await sleep(1500);
  (await page.getByTestId('right-bar').first().isVisible().catch(() => false)) || (await page.getByTestId('bar-toggle').click().catch(() => undefined));
  await sleep(1500);
  const field = page.getByTestId('right-bar').getByLabel('Fill hex').first();
  await field.scrollIntoViewIfNeeded();
  await field.click();
  await page.keyboard.press('Meta+a');
  await page.keyboard.type(`#${hex}`);
  await page.keyboard.press('Enter');
  await sleep(COLOUR_SETTLE_MS);
  const apply = page.locator('[data-action=preview-apply]');
  (await apply.count()) > 0 && (await apply.first().click().catch(() => undefined));
  await sleep(COLOUR_SETTLE_MS);

  return { computed: await heading.evaluate((element) => getComputedStyle(element).color), held: WAITING_FOR_HOST.test(await page.locator('body').innerText()) };
}

const PICTURE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const BOARD_SETTLE_MS = 2500;

async function closeChatWindow(page: Page): Promise<void> {
  const close = page.getByTestId('chat-window').getByRole('button', { name: /close|minimi[sz]e/i }).first();
  (await close.count()) > 0 && (await close.click({ timeout: 5000 }).catch(() => undefined));
  await sleep(1000);
}

export async function addBoard(page: Page, name: string, note: string): Promise<void> {
  await closeChatWindow(page);
  await page.getByTestId('boards-mode').click();
  await sleep(1500);
  await page.getByTestId('board-new').click();
  await sleep(BOARD_SETTLE_MS);
  await page.getByTestId('board-rename').fill(name);
  await page.getByTestId('board-rename').press('Enter');
  await page.getByTestId('board-add-text').click();
  await sleep(1500);
  const editor = page.getByTestId('board-text-edit');
  (await editor.count()) === 0 && (await page.getByTestId('board-text').first().dblclick());
  await editor.first().click();
  await page.keyboard.press('Meta+a');
  await page.keyboard.type(note);
  await page.keyboard.press('Escape');
  await sleep(1500);
  await page.getByTestId('board-image-input').setInputFiles({ name: 'journey.png', mimeType: 'image/png', buffer: PICTURE });
  await sleep(BOARD_SETTLE_MS);
  await page.getByTestId('design-mode').click();
  await sleep(1000);
}
