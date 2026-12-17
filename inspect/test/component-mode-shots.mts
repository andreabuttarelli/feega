import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS ?? join(homedir(), 'Documents/feega-videos/shots/component-mode');
const COMPONENT = process.env.COMPONENT ?? 'Callout';
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(process.env.INSPECT_APP_ROOT!);
const { page } = panel;
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });

await page.locator('[data-testid="components-tab"]').click();
await page.locator('[data-testid="component-folder"]').first().waitFor();
for (const _ of [1, 2, 3, 4]) {
  await page.locator('[data-testid="components"] [aria-expanded="false"]').evaluateAll((f) => f.forEach((x) => (x as HTMLElement).click()));
  await page.waitForTimeout(200);
}
await page.locator(`[data-testid="component-row"][data-name="${COMPONENT}"]`).click();
await page.locator('[data-testid="variant-chip"]').waitFor();
await page.waitForTimeout(3000);

const children = page.locator('[data-testid="component-props"] [data-field="children"]');
await children.waitFor();
await shot('children-prop');
assert.equal(await children.inputValue(), 'Text', 'sample children read as their text');
await children.fill('Hello');
await children.press('Enter');
await page.waitForTimeout(1500);
await shot('children-edited');

await page.locator('[data-testid="variant-chip"]').click();
await page.locator('[data-testid="variant-item"]').nth(1).click();
await page.waitForTimeout(500);
await shot('variant-picked');
assert.equal(await page.locator('[data-testid="variant-item"]').count(), 0, 'the variant menu closes after a pick');

await page.locator('[data-testid="layers-tab"]').click();
await page.locator('[data-testid="page-row"]').first().click();
await page.waitForTimeout(4000);
await shot('page-after-component');
assert.equal(await page.locator('[data-testid="component-params"]').count(), 0, 'clicking a page leaves the component');

await panel.close();
process.exit(0);
