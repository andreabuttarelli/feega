import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ENTRY = fileURLToPath(new URL('./site-viewport.js', import.meta.url));
const SYSTEM_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BROWSER = [chromium.executablePath(), SYSTEM_CHROME].find((path) => existsSync(path));
const DESKTOP = { width: 1440, height: 4500 };

const pageWith = (hero: string) => `<!doctype html><html><head><style>
  body { margin: 0; font: 16px sans-serif; }
  .tied { min-height: calc(100svh - 3.5rem); display: flex; }
  .tied > .fill { height: 100%; flex: 1; }
  .screen { height: 100vh; }
  .fixed { min-height: 720px; }
  .capped { height: 100vh; max-height: 640px; }
</style></head><body>
  <header style="height: 56px">Nav</header>
  <main data-feega-src="src/routes/+page.svelte:1:1">${hero}<section data-feega-src="src/routes/+page.svelte:20:3"><p>Rest of the page</p></section></main>
</body></html>`;

describe.skipIf(!BROWSER)('viewportTiedOf', () => {
  let browser: Browser;
  let page: Page;
  let script: string;

  beforeAll(async () => {
    const out = await build({ entryPoints: [ENTRY], bundle: true, write: false, format: 'iife', globalName: 'feegaViewport' });
    script = out.outputFiles[0].text;
    browser = await chromium.launch({ executablePath: BROWSER });
    page = await browser.newPage({ viewport: DESKTOP });
  });

  afterAll(async () => {
    await browser?.close();
  });

  const tiedIn = async (hero: string) => {
    await page.setContent(pageWith(hero));
    await page.addScriptTag({ content: script });

    return page.evaluate(() => (window as unknown as { feegaViewport: { viewportTiedOf: (w: Window) => unknown } }).feegaViewport.viewportTiedOf(window));
  };

  it('flags a hero whose min-height is calc(100svh - 3.5rem)', async () => {
    const tied = await tiedIn('<section class="tied" data-feega-src="src/lib/Hero.svelte:4:1"><div class="fill"><h1>Hello</h1></div></section>');

    expect(tied).toEqual([{ src: 'src/lib/Hero.svelte:4:1', tag: 'section', growth: 400 }]);
  });

  it('flags a section as tall as the screen', async () => {
    expect(await tiedIn('<section class="screen" data-feega-src="src/lib/Hero.svelte:4:1"></section>')).toEqual([{ src: 'src/lib/Hero.svelte:4:1', tag: 'section', growth: 400 }]);
  });

  it('does not flag a hero with a fixed min-height', async () => {
    expect(await tiedIn('<section class="fixed" data-feega-src="src/lib/Hero.svelte:4:1"><h1>Hello</h1></section>')).toEqual([]);
  });

  it('does not flag a viewport hero capped by max-height', async () => {
    expect(await tiedIn('<section class="capped" data-feega-src="src/lib/Hero.svelte:4:1"><h1>Hello</h1></section>')).toEqual([]);
  });

  it('leaves the page it measured untouched', async () => {
    await tiedIn('<section class="tied" data-feega-src="src/lib/Hero.svelte:4:1"></section>');

    expect(await page.evaluate(() => document.querySelectorAll('iframe').length)).toBe(0);
  });
});
