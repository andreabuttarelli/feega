import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS ?? join(homedir(), 'Documents/feega-videos/shots/slug-picker');
const PHASE = process.env.PHASE ?? 'run';
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(process.env.INSPECT_APP_ROOT!);
const { page } = panel;
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${PHASE}-${name}.png`) });
const frameUrls = () => page.locator('[data-testid="pages-canvas"] [data-testid="canvas-frame"] iframe').evaluateAll((all) => all.map((f) => f.getAttribute('src') ?? ''));

await page.locator('[data-testid="layers-tab"]').click();
await page.locator('[data-testid="pages"] [aria-expanded="false"] .tree-twist').evaluateAll((twists) => twists.forEach((t) => (t as HTMLElement).click()));
await page.waitForFunction(() => document.querySelectorAll('[data-testid="page-row"]').length > 1, undefined, { timeout: 120_000 });
await page.locator('[data-testid="pages"] [aria-expanded="false"] .tree-twist').evaluateAll((twists) => twists.forEach((t) => (t as HTMLElement).click()));
await page.locator('[data-testid="page-row"][data-route="/[doc=legal]"]').click();
await page.locator('[data-testid="param-chip"]').waitFor();
await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="canvas-frame"] iframe')].some((f) => f.getAttribute('data-ready') === 'true'), undefined, { timeout: 90_000 });
await shot('before');
console.log('before', await frameUrls());

await page.locator('[data-testid="param-chip"]').click();
await page.locator('[data-testid="param-item"][data-path$="/privacy"]').click();
await page.waitForTimeout(5000);
await shot('after');
const after = await frameUrls();
console.log('after', after);
assert.ok(after.length > 0 && after.every((url) => url.includes('/privacy')), 'every frame shows privacy');

await panel.close();
