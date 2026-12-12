import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const APP = process.env.INSPECT_APP_ROOT ?? join(import.meta.dirname, 'fixtures/plugins-app');
const PREVIEWS = process.env.PRO_PREVIEWS ?? 'https://oh.feega.app';
const SHOTS = join(homedir(), 'Documents/feega-videos/shots/2026-11-30-pro-live');
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(APP);
const { page } = panel;
await page.context().route('https://oh.feega.app/api/v1/library/pro/**', async (route) => {
  const url = route.request().url().replace('https://oh.feega.app', PREVIEWS);
  const response = await fetch(url);
  await route.fulfill({ status: response.status, contentType: 'text/html', body: await response.text() });
});

const shot = (name: string) => page.screenshot({ path: join(SHOTS, `editor-${name}.png`) });
const settle = () => page.waitForTimeout(2500);

await panel.pickAt('h1');
await page.locator('[data-testid=insert-button]').click();
await page.locator('[data-op=library]').click();
await page.locator('[data-testid=library-item]').first().waitFor();
await page.locator('[data-testid=library-tier-pro]').click();
await settle();
await shot('01-grid-pro');
await page.locator('[data-testid=library-collection]').selectOption('retro-desktop');
await settle();
await shot('02-grid-retro-desktop');
await page.locator('[data-testid=library-collection]').selectOption('glitch');
await settle();
await shot('03-grid-glitch');
await page.locator('[data-theme-choice=dark]').click();
await settle();
await shot('04-grid-glitch-dark');
await page.locator('[data-testid=library-tab-page]').click();
await settle();
await shot('05-grid-pages-glitch');

await page.locator('[data-testid=library-collection]').selectOption('all');
await page.locator('[data-testid=library-tab-section]').click();
await page.locator('[data-testid=library-item][data-locked=true] [data-testid=library-open]').first().click();
await page.locator('[data-testid=library-detail]').waitFor();
await settle();
await shot('06-detail-desktop-dark');
await page.locator('[data-theme-choice=light]').click();
await settle();
await shot('07-detail-desktop-light');
await page.locator('[data-testid=library-viewport-mobile]').click();
await settle();
await shot('08-detail-mobile');
await panel.close();
