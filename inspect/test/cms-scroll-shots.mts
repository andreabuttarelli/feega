import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('../../landing', import.meta.url));
const SETTLE_MS = 2500;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(SITE, DARK);
const { page } = panel;
await page.waitForTimeout(SETTLE_MS);
const settle = (ms = SETTLE_MS) => page.waitForTimeout(ms);
const shot = async (name: string) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

await page.locator('[data-mode=cms]').click();
await page.locator('[data-testid=collections-bar]').waitFor();
await settle(1500);
await page.locator('[data-testid=collection-page]', { hasText: 'Home' }).first().click();
await page.locator('[data-testid=page-form] [data-action=see]').first().waitFor({ timeout: 60000 });
await settle(4000);

await page.locator('[data-testid=page-form] [data-action=see]').nth(4).click();
await settle(1500);
const outline = page.locator('[data-testid=seen-outline]');
const top = async () => (await outline.boundingBox())!.y;
const before = await top();
await shot('19-cms-scroll-before');

const preview = (await page.locator('[data-testid=content-editor]').boundingBox())!;
await page.mouse.move(preview.x + 200, preview.y + 300);
await page.waitForTimeout(600);
const hoverBefore = (await page.locator('[data-testid=hover-outline]').boundingBox())?.y;
await page.mouse.wheel(0, 150);
await settle(1000);
const after = await top();
const hoverAfter = (await page.locator('[data-testid=hover-outline]').boundingBox())?.y;
console.log('selection', before, '->', after, 'hover', hoverBefore, '->', hoverAfter);
assert.notEqual(after, before, 'the selection outline follows the scroll');
if (hoverBefore !== undefined && hoverAfter !== undefined) {
  assert.notEqual(hoverAfter, hoverBefore, 'the hover box follows the scroll');
}
await shot('19-cms-scroll');

await page.mouse.wheel(0, 3000);
await settle(1000);
const gone = await outline.boundingBox();
console.log('far away', gone);
await panel.close();
process.exit(0);
