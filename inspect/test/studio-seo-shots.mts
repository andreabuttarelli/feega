import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const SHOTS = process.env.SHOTS!;
const PORT = Number(process.env.STUDIO_PORT ?? 4812);
mkdirSync(SHOTS, { recursive: true });

const root = fileURLToPath(new URL('./studio-seo', import.meta.url));
const server = await createServer({ root, configFile: false, plugins: [svelte()], server: { port: PORT, fs: { strict: false } }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 1100 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`http://localhost:${PORT}/`);
const wait = (ms: number) => page.waitForTimeout(ms);
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `studio-${name}.png`) });
const repo = () => page.evaluate(() => (window as unknown as { repo: Record<string, string> }).repo);

await page.locator('[data-testid=seo-form]').waitFor({ timeout: 30000 });
await wait(1500);
await shot('01-home');

await page.locator('[data-testid=seo-title]').fill('Northwind Coffee');
await page.locator('[data-testid=seo-title]').blur();
await wait(1500);
await page.locator('[data-testid=seo-description]').fill('Coffee roasted weekly.');
await page.locator('[data-testid=seo-description]').blur();
await wait(1500);
await shot('02-drafted');

const publish = page.getByRole('button', { name: /publish/i }).first();
console.log('publish enabled:', await publish.isEnabled());
await publish.click();
await wait(2500);
const after = (await repo())['src/routes/+page.svelte'];
console.log(after);
assert.ok(after.includes('<title>Northwind Coffee</title>'));
assert.ok(after.includes('Coffee roasted weekly.'));
await shot('03-published');
await browser.close();
await server.close();
process.exit(0);
