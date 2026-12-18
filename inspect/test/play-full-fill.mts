import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const OUT = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 6000;
const SIZES = [
  { width: 1600, height: 900 },
  { width: 1200, height: 800 }
];
const root = mkdtempSync(join(tmpdir(), 'play-full-'));
mkdirSync(OUT, { recursive: true });
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const { page, close } = await openPanel(root, DARK, undefined, undefined, { opensOnFlows: true });
await page.setViewportSize({ width: 1700, height: 1000 });
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(SETTLE_MS);
await page.waitForTimeout(SETTLE_MS);

await page.locator('[data-testid=page-play]').click();
await page.locator('[data-testid=play-view]').waitFor();
await page.locator('[data-testid=play-bar] [data-testid=device-button]').click();
await page.getByRole('menuitem', { name: /^Desktop/ }).first().click();
await page.evaluate(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
await page.locator('[data-testid=play-full]').click();
await page.waitForTimeout(1000);

for (const size of SIZES) {
  await page.setViewportSize(size);
  await page.waitForTimeout(800);
  const box = (await page.locator('[data-testid=play-frame]').boundingBox())!;
  await page.screenshot({ path: join(OUT, `full-${size.width}x${size.height}.png`) });
  assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, size.width, size.height], `frame fills ${size.width}x${size.height}`);
}

await page.locator('[data-testid=play-full-exit]').click();
await page.locator('[data-testid=play-bar]').waitFor();
const label = await page.locator('[data-testid=play-bar] [data-testid=device-button]').getAttribute('aria-label');
assert.match(label!, /Desktop/, 'device choice restored after leaving full screen');

await close();
console.log('ok');
