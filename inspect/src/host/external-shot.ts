import type { Viewport } from './flow-record';

export enum ShotOutcome {
  Picture = 'picture',
  Refused = 'refused',
  NoBrowser = 'no-browser',
  Failed = 'failed'
}

export type ExternalShot = { outcome: ShotOutcome.Picture; png: string } | { outcome: Exclude<ShotOutcome, ShotOutcome.Picture>; reason: string };

export type BrowserTarget = { channel: string };

export type ShotPage = {
  goto: (url: string, options: { timeout: number; waitUntil: 'load' }) => Promise<unknown>;
  screenshot: (options: { type: 'png'; timeout: number }) => Promise<Buffer>;
};

export type ShotContext = { newPage: () => Promise<ShotPage>; close: () => Promise<void> };

export type ShotBrowser = { newContext: (options: { width: number; height: number }) => Promise<ShotContext>; close: () => Promise<void> };

export type Launcher = (target: BrowserTarget) => Promise<ShotBrowser>;

const WEB_PROTOCOLS = new Set(['http:', 'https:']);

const NO_BROWSER = 'No browser found. Install Chrome or Edge to picture pages on other sites.';

export const browserTargets = (): BrowserTarget[] => [{ channel: 'chrome' }, { channel: 'msedge' }];

const isWebUrl = (url: string): boolean => URL.canParse(url) && WEB_PROTOCOLS.has(new URL(url).protocol);

async function firstBrowser(launch: Launcher, targets: BrowserTarget[]): Promise<ShotBrowser | null> {
  for (const target of targets) {
    const browser = await launch(target).catch(() => null);
    if (browser) {
      return browser;
    }
  }

  return null;
}

export type ExternalShotDeps = { launch: Launcher; targets: BrowserTarget[]; timeoutMs: number };

export const externalShot = ({ launch, targets, timeoutMs }: ExternalShotDeps) =>
  async function shoot(url: string, viewport: Viewport): Promise<ExternalShot> {
    if (!isWebUrl(url)) {
      return { outcome: ShotOutcome.Refused, reason: 'Only http and https pages can be pictured.' };
    }
    const browser = await firstBrowser(launch, targets);
    if (!browser) {
      return { outcome: ShotOutcome.NoBrowser, reason: NO_BROWSER };
    }
    const context = await browser.newContext({ width: viewport.w, height: viewport.h }).catch(() => null);
    try {
      const page = await context?.newPage();
      await page?.goto(url, { timeout: timeoutMs, waitUntil: 'load' });
      const png = await page?.screenshot({ type: 'png', timeout: timeoutMs });

      return png ? { outcome: ShotOutcome.Picture, png: png.toString('base64') } : { outcome: ShotOutcome.Failed, reason: 'The browser could not open a page.' };
    } catch (error) {
      return { outcome: ShotOutcome.Failed, reason: (error as Error).message };
    } finally {
      await context?.close().catch(() => undefined);
      await browser.close().catch(() => undefined);
    }
  };
