import type { Browser, BrowserContext, Page } from 'playwright';
import { ANNOTATE_SCRIPT } from './keep-text';
import { VIEWPORT, Screen, type Asset, type Audit, type Crawler, type Judge, type Visit } from './ports';
import type { Luma } from './ssim';

const NAVIGATION_TIMEOUT_MS = 45000;
const SCROLL_STEP_PX = 500;
const SCROLL_PAUSE_MS = 150;
const SETTLE_MS = 1200;
const AUDIT_LOAD_MS = 2500;
const AUDIT_SCROLL_STEP_PX = 600;
const AUDIT_SCROLL_PAUSE_MS = 100;
const AUDIT_END_MS = 800;
const MENU_CLICK_TIMEOUT_MS = 1500;
const MENU_OPEN_MS = 500;
const MENUS_TRIED = 3;
const HTTP_OK = 200;
const HTTP_FAILED = 400;
const HTTP_NOT_FOUND = 404;
const MENU_SELECTOR = 'button[aria-label*="menu" i], button[aria-label*="nav" i], [class*="burger" i], [class*="hamburger" i], [data-testid*="menu" i]';
const LOCAL_SCHEMES = ['data:', 'blob:'];

type Surface = { width: number; height: number };

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += SCROLL_STEP_PX) {
    await page.evaluate((to) => window.scrollTo(0, to), y);
    await page.waitForTimeout(SCROLL_PAUSE_MS);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(SETTLE_MS);
}

function record(context: BrowserContext, into: Map<string, Asset>): void {
  context.on('response', async (response) => {
    if (response.status() !== HTTP_OK || response.request().resourceType() === 'document') {
      return;
    }
    try {
      into.set(response.url(), { body: await response.body(), contentType: response.headers()['content-type'] ?? '' });
    } catch {
      return;
    }
  });
}

async function scrollThrough(page: Page): Promise<void> {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += AUDIT_SCROLL_STEP_PX) {
    await page.evaluate((to) => window.scrollTo(0, to), y);
    await page.waitForTimeout(AUDIT_SCROLL_PAUSE_MS);
  }
}

export class PlaywrightSite implements Crawler, Judge {
  private readonly assets = new Map<string, Asset>();
  private readonly missing = new Set<string>();

  private constructor(
    private readonly browser: Browser,
    private readonly contexts: Record<Screen, BrowserContext>,
    private readonly imaging: Page
  ) {}

  static async open(browser: Browser): Promise<PlaywrightSite> {
    const desktop = await browser.newContext({ viewport: VIEWPORT[Screen.Desktop] });
    const phone = await browser.newContext({ viewport: VIEWPORT[Screen.Phone] });
    const imaging = await (await browser.newContext()).newPage();
    const site = new PlaywrightSite(browser, { [Screen.Desktop]: desktop, [Screen.Phone]: phone }, imaging);
    record(desktop, site.assets);
    record(phone, site.assets);
    [desktop, phone].forEach((context) => context.on('response', (response) => response.status() === HTTP_NOT_FOUND && site.missing.add(new URL(response.url()).pathname)));

    return site;
  }

  async close(): Promise<void> {
    await this.browser.close();
  }

  captured(): Map<string, Asset> {
    return this.assets;
  }

  absent(): Set<string> {
    return this.missing;
  }

  async get(url: string): Promise<Asset | null> {
    try {
      const response = await this.contexts[Screen.Desktop].request.get(url);

      return response.ok() ? { body: await response.body(), contentType: response.headers()['content-type'] ?? '' } : null;
    } catch {
      return null;
    }
  }

  async visit(url: string, screen: Screen): Promise<Visit> {
    const page = await this.contexts[screen].newPage();
    try {
      const response = await page.goto(url, { waitUntil: 'load', timeout: NAVIGATION_TIMEOUT_MS });
      if (!response) {
        return { ok: false, why: 'no response' };
      }
      const served = await response.text();
      await settle(page);
      await page.evaluate(ANNOTATE_SCRIPT);

      return {
        ok: true,
        page: {
          status: response.status(),
          finalUrl: page.url(),
          served,
          rendered: await page.content(),
          text: await page.evaluate(() => document.body.innerText.trim()),
          links: await page.$$eval('a[href]', (anchors) => anchors.map((a) => (a as HTMLAnchorElement).href))
        }
      };
    } catch (error) {
      return { ok: false, why: `navigation failed: ${String(error).slice(0, 80)}` };
    } finally {
      await page.close();
    }
  }

  async menuLinks(url: string): Promise<string[]> {
    const page = await this.contexts[Screen.Phone].newPage();
    try {
      await page.goto(url, { waitUntil: 'load', timeout: NAVIGATION_TIMEOUT_MS });
      await settle(page);
      for (const button of (await page.$$(MENU_SELECTOR)).slice(0, MENUS_TRIED)) {
        await button.click({ timeout: MENU_CLICK_TIMEOUT_MS }).catch(() => undefined);
        await page.waitForTimeout(MENU_OPEN_MS);
      }

      return await page.$$eval('a[href]', (anchors) => anchors.map((a) => (a as HTMLAnchorElement).href));
    } catch {
      return [];
    } finally {
      await page.close();
    }
  }

  async shoot(url: string, screen: Screen): Promise<Buffer> {
    const context = await this.browser.newContext({ viewport: VIEWPORT[screen] });
    try {
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'load', timeout: NAVIGATION_TIMEOUT_MS });
      await settle(page);

      return await page.screenshot({ fullPage: true });
    } finally {
      await context.close();
    }
  }

  async audit(url: string, screen: Screen): Promise<Audit> {
    const context = await this.browser.newContext({ viewport: VIEWPORT[screen] });
    const origin = new URL(url).origin;
    const external = new Set<string>();
    const missing = new Set<string>();
    let requests = 0;
    try {
      const page = await context.newPage();
      page.on('request', (request) => {
        requests++;
        const target = request.url();
        if (!target.startsWith(`${origin}/`) && !LOCAL_SCHEMES.some((scheme) => target.startsWith(scheme))) {
          external.add(`${request.method()} ${target.slice(0, 140)}`);
        }
      });
      page.on('response', (response) => response.status() >= HTTP_FAILED && response.url().startsWith(`${origin}/`) && missing.add(`${response.status()} ${response.url()}`));
      await page.goto(url, { waitUntil: 'load', timeout: NAVIGATION_TIMEOUT_MS });
      await page.waitForTimeout(AUDIT_LOAD_MS);
      await scrollThrough(page);
      await page.waitForTimeout(AUDIT_END_MS);
    } finally {
      await context.close();
    }

    return { requests, external: [...external], missing: [...missing] };
  }

  async lumaOf(png: Buffer): Promise<Luma> {
    const raw = await this.imaging.evaluate(decodeToLuma, png.toString('base64'));

    return { width: raw.width, height: raw.height, pixels: new Uint8Array(Buffer.from(raw.base64, 'base64')) };
  }

  async sideBySide(left: Buffer, right: Buffer): Promise<Buffer> {
    const encoded = await this.imaging.evaluate(composeSideBySide, [left.toString('base64'), right.toString('base64')]);

    return Buffer.from(encoded, 'base64');
  }
}

async function decodeToLuma(base64: string): Promise<{ width: number; height: number; base64: string }> {
  const BAND = 2000;
  const CHUNK = 0x8000;
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const pixels = new Uint8Array(bitmap.width * bitmap.height);
  const band = new OffscreenCanvas(bitmap.width, BAND);
  const context = band.getContext('2d', { willReadFrequently: true })!;
  for (let top = 0; top < bitmap.height; top += BAND) {
    const rows = Math.min(BAND, bitmap.height - top);
    context.clearRect(0, 0, bitmap.width, BAND);
    context.drawImage(bitmap, 0, -top);
    const { data } = context.getImageData(0, 0, bitmap.width, rows);
    for (let i = 0; i < bitmap.width * rows; i++) {
      pixels[top * bitmap.width + i] = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) | 0;
    }
  }

  let binary = '';
  for (let i = 0; i < pixels.length; i += CHUNK) {
    binary += String.fromCharCode(...pixels.subarray(i, i + CHUNK));
  }

  return { width: bitmap.width, height: bitmap.height, base64: btoa(binary) };
}

async function composeSideBySide([left, right]: string[]): Promise<string> {
  const GAP = 20;
  const MAX_HEIGHT = 5000;
  const decode = (base64: string) => createImageBitmap(new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], { type: 'image/png' }));
  const [a, b] = await Promise.all([decode(left), decode(right)]);
  const canvas = new OffscreenCanvas(a.width + GAP + b.width, Math.min(Math.max(a.height, b.height), MAX_HEIGHT));
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#ff00ff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(a, 0, 0);
  context.drawImage(b, a.width + GAP, 0);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  const buffer = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < buffer.length; i += 0x8000) {
    binary += String.fromCharCode(...buffer.subarray(i, i + 0x8000));
  }

  return btoa(binary);
}
