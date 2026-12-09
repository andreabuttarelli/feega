import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const SHOTS = process.env.SHOTS!;
const PORT = Number(process.env.STUDIO_PORT ?? 4813);
mkdirSync(SHOTS, { recursive: true });

const root = fileURLToPath(new URL('./studio-labels', import.meta.url));
const server = await createServer({ root, configFile: false, plugins: [svelte()], resolve: { conditions: ['browser'] }, server: { port: PORT, fs: { strict: false } }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome' });
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function open(width: number, height: number, query: string) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(`http://localhost:${PORT}/${query}`);
  await page.locator('[data-field-at]').first().waitFor({ timeout: 30000 });
  await wait(800);

  return page;
}

const overflowing = (page: import('playwright').Page) =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>('body *')].filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'visible' && el.clientWidth > 0 && !el.closest('iframe')).map((el) => `${el.tagName}.${el.className}`).slice(0, 8));

const wide = await open(1280, 800, '');
console.log('labels', await wide.locator('.pf-field label, .pf-field .pf-label').allTextContents());
await wide.screenshot({ path: join(SHOTS, '01-desktop.png') });

const site = wide.frameLocator('iframe');
await site.locator('h1').hover();
await wait(200);
await wide.screenshot({ path: join(SHOTS, '02-desktop-hover.png') });

await site.locator('#pricing p').first().click();
await wait(500);
await wide.screenshot({ path: join(SHOTS, '03-desktop-selected.png') });

await site.locator('h1').dblclick();
await wait(200);
await wide.keyboard.type('Ship it today');
await wide.screenshot({ path: join(SHOTS, '04-desktop-inline-editing.png') });
await wide.keyboard.press('Enter');
await wait(1500);
await wide.screenshot({ path: join(SHOTS, '05-desktop-committed.png') });

await site.locator('.btn').first().dblclick();
await wide.keyboard.type('Nope');
await wide.keyboard.press('Escape');
await wait(300);
assert.equal(await site.locator('.btn').first().textContent(), 'Start free');

await site.locator('footer').hover();
await wait(200);
await wide.screenshot({ path: join(SHOTS, '06-desktop-developer-hint.png') });

console.log('desktop overflow', await overflowing(wide));
const count = await wide.locator('[data-testid=publish-count]').textContent();
console.log('pending', count);
await wide.locator('[data-testid=publish]').click();
await wait(1500);
console.log('published', await wide.evaluate(() => (window as unknown as { published: string[] }).published));
await wide.screenshot({ path: join(SHOTS, '07-desktop-published.png') });

const narrow = await open(400, 800, '?layout=narrow');
await narrow.screenshot({ path: join(SHOTS, '08-narrow.png') });
await narrow.locator('[data-field-at] input, [data-field-at] textarea').first().fill('Ship it now');
await narrow.locator('[data-field-at] input, [data-field-at] textarea').first().blur();
await wait(1500);
await narrow.screenshot({ path: join(SHOTS, '09-narrow-pending.png') });
console.log('narrow overflow', await overflowing(narrow));

await browser.close();
await server.close();
process.exit(0);
