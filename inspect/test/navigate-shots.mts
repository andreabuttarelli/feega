import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';
import { breakpointsOf } from '../src/host/breakpoints.ts';
import { themesOf } from '../src/host/themes.ts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
const PAGE = `<section class="hero"><h1>Pricing</h1><a href="/signup">Sign up</a></section><style>:global(body){margin:0;font-family:system-ui;background:#0b1020;color:#e8ecf7}.hero{padding:90px 64px}h1{font-size:76px;margin:0 0 20px}a{color:#ff6a1a}</style>`;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'navigate-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, 'src/routes/+page.svelte'), PAGE);

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.setViewportSize({ width: 1600, height: 1000 });
await page.waitForTimeout(SETTLE_MS);
await panel.reply({ kind: 'app', url: panel.url, styling: panel.styling, prefs: { size: 'full', custom: { width: 1280, height: 800 }, barClosed: false, editorMode: 'design', route: '/' }, breakpoints: await breakpointsOf(root), themes: await themesOf(root) });
await page.frameLocator('[data-testid=app-frame]').locator('body').waitFor({ timeout: 60_000 });
await page.waitForTimeout(SETTLE_MS);

const box = (await panel.frame.locator('h1').first().boundingBox())!;
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
await page.locator('[data-testid=element-style-tab]').waitFor({ timeout: 20_000 });
console.log('design: style tab', await page.locator('[data-testid=element-style-tab]').count());

await page.locator('[data-mode=navigate]').last().click();
await page.waitForTimeout(1000);
console.log('navigate: style tab', await page.locator('[data-testid=element-style-tab]').count(), 'selection', await page.locator('[data-testid=selection]').count());
await page.screenshot({ path: join(SHOTS, '15-navigate.png') });

await page.locator('[data-mode=design]').last().click();
await page.waitForTimeout(1000);
console.log('design again: style tab', await page.locator('[data-testid=element-style-tab]').count());
await panel.close();
process.exit(0);
