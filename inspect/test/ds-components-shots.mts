import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS!;
const COMPONENT = process.env.DS_COMPONENT ?? 'Modal';
const SETTLE_MS = 6000;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(process.env.INSPECT_APP_ROOT!);
const { page } = panel;
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });

await page.waitForTimeout(SETTLE_MS);
await page.getByRole('radio', { name: /design system/i }).first().click();
await page.locator('[data-testid=component-library]').waitFor({ timeout: 10000 });
await page.locator('[data-testid=component-library]').scrollIntoViewIfNeeded();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=component-preview] img').length >= 5, undefined, { timeout: 60000 }).catch(() => undefined);
await page.waitForTimeout(500);
console.log('previews', await page.locator('[data-testid=component-preview] img').count(), 'skeletons', await page.locator('[data-testid=component-skeleton]').count());
await shot('1-design-system-components');
console.log('cards', await page.locator('[data-testid=component-card]').allInnerTexts());

const buttonCell = page.locator('[data-testid=component-card][data-name=Button]').locator('xpath=..');
await buttonCell.hover();
await buttonCell.locator('[data-testid=component-next]').click();
await buttonCell.locator('[data-testid=component-next]').click();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=component-skeleton]').length === 0, undefined, { timeout: 30000 });
await page.waitForTimeout(500);
assert.equal(await page.locator('[data-testid=component-props]').count(), 0, 'chevrons do not open Focus');
await shot('1b-carousel-mid');
await buttonCell.locator('[data-testid=component-next]').click();
await buttonCell.locator('[data-testid=component-next]').click();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=component-skeleton]').length === 0, undefined, { timeout: 30000 });
await page.waitForTimeout(500);
await shot('1c-carousel-ghost');

await page.locator(`[data-testid=component-card][data-name=${COMPONENT}]`).click();
await page.locator('[data-testid=component-props]').waitFor({ timeout: 8000 }).catch(async (e) => {
  await shot('2-failed');
  throw e;
});
await page.waitForTimeout(2500);
await shot('2-focus-from-design-system');
assert.ok((await page.locator('[data-testid=layers]').innerText()).includes(COMPONENT));
console.log('props', (await page.locator('[data-testid=component-props]').count()) > 0 ? 'mount' : 'snapshot');

await panel.close();
process.exit(0);
