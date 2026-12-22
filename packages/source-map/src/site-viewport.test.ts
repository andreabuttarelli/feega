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

  const SRC = 'data-feega-src="src/lib/Hero.svelte:4:1"';
  const FILL_PAGE = 'html, body { height: 100%; margin: 0 }';

  const TIED_FIXTURES: Record<string, { css: string; html: string }> = {
    vh: { css: '.a { min-height: 100vh }', html: `<section class="a" ${SRC}></section>` },
    svh: { css: '.a { height: 100svh }', html: `<section class="a" ${SRC}></section>` },
    dvh: { css: '.a { height: 100dvh }', html: `<section class="a" ${SRC}></section>` },
    lvh: { css: '.a { height: 100lvh }', html: `<section class="a" ${SRC}></section>` },
    vmin: { css: '.a { height: 100vmin }', html: `<section class="a" ${SRC}></section>` },
    vb: { css: '.a { height: 100vb }', html: `<section class="a" ${SRC}></section>` },
    blockSize: { css: '.a { min-block-size: 100vh }', html: `<section class="a" ${SRC}></section>` },
    calc: { css: '.a { height: calc(100vh - 56px) }', html: `<section class="a" ${SRC}></section>` },
    max: { css: '.a { height: max(100vh, 300px) }', html: `<section class="a" ${SRC}></section>` },
    percent: { css: `${FILL_PAGE} .a { height: 100% }`, html: `<section class="a" ${SRC}></section>` },
    percentBlock: { css: `${FILL_PAGE} .a { block-size: 100% }`, html: `<section class="a" ${SRC}></section>` },
    mediaMin: { css: '.a { height: 500px } @media (min-height: 1000px) { .a { height: 900px } }', html: `<section class="a" ${SRC}></section>` },
    mediaRange: { css: '.a { height: 500px } @media (height > 1000px) { .a { height: 900px } }', html: `<section class="a" ${SRC}></section>` },
    inline: { css: '', html: `<section style="height: 100vh" ${SRC}></section>` },
    inlinePercent: { css: FILL_PAGE, html: `<section style="height: 100%" ${SRC}></section>` }
  };

  const UNTIED_FIXTURES: Record<string, { css: string; html: string }> = {
    padding: { css: '.a { padding: 60vh 0 }', html: `<section class="a" ${SRC}></section>` },
    fixedBottom: { css: '.a { position: fixed; top: 0; bottom: 0; left: 0; width: 10px }', html: `<section class="a" ${SRC}></section>` },
    fixedInset: { css: '.a { position: fixed; inset: 0 }', html: `<section class="a" ${SRC}></section>` },
    absoluteBottom: { css: '.a { position: absolute; top: 0; bottom: 0; width: 10px }', html: `<section class="a" ${SRC}></section>` },
    inlineBottom: { css: '', html: `<section style="position: fixed; top: 0; bottom: 0; width: 10px" ${SRC}></section>` },
    px: { css: '.a { min-height: 720px; margin-bottom: 12px }', html: `<section class="a" ${SRC}></section>` },
    width: { css: '.a { width: 100vw; height: 40px; padding-bottom: 8px }', html: `<section class="a" ${SRC}></section>` },
    words: { css: '', html: `<section ${SRC}><p>Stretch to the bottom, inset by height</p></section>` }
  };

  const bothIn = async ({ css, html }: { css: string; html: string }) => {
    await page.setContent(`<!doctype html><html><head><style>body{margin:0}${css}</style></head><body>${html}</body></html>`);
    await page.addScriptTag({ content: script });

    return page.evaluate(() => {
      const api = (window as unknown as { feegaViewport: { viewportTiedOf: (w: Window, o?: { gated: boolean }) => unknown[]; viewportMayTie: (d: Document, css: string) => boolean } }).feegaViewport;

      return { full: api.viewportTiedOf(window, { gated: false }), gated: api.viewportTiedOf(window) };
    });
  };

  for (const [name, fixture] of Object.entries(TIED_FIXTURES)) {
    it(`the gate keeps a tied page (${name})`, async () => {
      const { full, gated } = await bothIn(fixture);

      expect(full.length).toBeGreaterThan(0);
      expect(gated).toEqual(full);
    });
  }

  for (const [name, fixture] of Object.entries(UNTIED_FIXTURES)) {
    it(`the gate agrees with the full check on a page the check does not flag (${name})`, async () => {
      const { full, gated } = await bothIn(fixture);

      expect(full).toEqual([]);
      expect(gated).toEqual([]);
    });
  }

  it('copies the page once while it does not change', async () => {
    await page.setContent(pageWith('<section class="screen" data-feega-src="src/lib/Hero.svelte:4:1"></section>'));
    await page.addScriptTag({ content: script });

    const copies = await page.evaluate(() => {
      const api = (window as unknown as { feegaViewport: { viewportTiedOf: (w: Window) => unknown[] } }).feegaViewport;
      let made = 0;
      const create = document.createElement.bind(document);
      document.createElement = ((tag: string, ...rest: never[]) => (tag === 'iframe' && made++, create(tag, ...rest))) as typeof document.createElement;
      const first = api.viewportTiedOf(window);
      const again = api.viewportTiedOf(window);
      const unchanged = made;
      document.body.appendChild(create('p')).textContent = 'new';
      const changed = api.viewportTiedOf(window);

      return { unchanged, after: made, same: JSON.stringify(first) === JSON.stringify(again) && JSON.stringify(first) === JSON.stringify(changed) };
    });

    expect(copies).toEqual({ unchanged: 1, after: 2, same: true });
  });
});
