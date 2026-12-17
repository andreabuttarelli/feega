import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS ?? join(homedir(), 'Documents/feega-videos/shots/params-bar');
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(process.env.INSPECT_APP_ROOT!);
const { page } = panel;
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });

await page.locator('[data-testid="layers-tab"]').click();
await page.locator('[data-testid="page-row"]').first().waitFor();
assert.equal(await page.locator('[data-testid="page-example"], [data-testid="custom-row"], [data-testid="not-found-badge"]').count(), 0, 'no sub-rows in the list');
await page.locator('[data-testid="new-page"]').waitFor();
await page.locator('[data-testid="pages"] [aria-expanded="false"] .tree-twist').evaluateAll((twists) => twists.forEach((t) => (t as HTMLElement).click()));
await page.locator('[data-testid="page-row"][data-route="/alternatives/[slug=alternative]"]').waitFor();
await shot('after-pages-tree');
await shot('after-pages-list');

const dynamic = page.locator('[data-testid="page-row"][data-route="/alternatives/[slug=alternative]"]');
await dynamic.click();
await page.locator('[data-testid="param-chip"]').waitFor();
await page.waitForTimeout(800);
await shot('after-pages-chip');

await page.locator('[data-testid="param-chip"]').click();
await page.locator('[data-testid="param-not-found"]').waitFor();
await shot('after-pages-popover');
await page.locator('[data-testid="param-item"]').first().waitFor();
await page.locator('[data-testid="sample-trigger"]').click();
assert.deepEqual(await page.locator('[data-testid="sample-item"]').evaluateAll((items) => items.map((i) => (i as HTMLElement).dataset.sample)), ['uuid', 'short-id', 'slug', 'number', 'not-found']);
await page.keyboard.press('Escape');
await page.locator('[data-testid="param-input"]').fill('my-custom-slug');
await page.locator('[data-testid="param-input"]').press('Enter');
await page.waitForTimeout(1200);
assert.match(await page.locator('[data-testid="param-chip"]').innerText(), /my-custom-slug/);
await shot('after-pages-custom');

await page.locator('[data-testid="new-page"]').click();
await page.locator('[data-testid="new-page-blank"]').click();
await page.locator('[data-testid="new-page-route"]').waitFor();
await shot('after-pages-new-page');
await page.locator('[data-testid="new-page"]').click();
await page.locator('[data-testid="new-page-blank"]').click();

await page.locator('[data-testid="components-tab"]').click();
await page.locator('[data-testid="component-folder"]').first().waitFor();
await page.locator('[data-testid="components"] [aria-expanded="false"]').evaluateAll((f) => f.forEach((x) => (x as HTMLElement).click()));
await page.locator('[data-testid="component-row"]').first().waitFor();
assert.equal(await page.locator('[data-testid="component-expand"]').count(), 0, 'no detail rows');
await page.locator('[data-testid="component-row"][data-name="CommandField"]').click();
await page.locator('[data-testid="variant-chip"]').waitFor();
await page.waitForTimeout(3500);
await shot('after-components-chip');

await page.locator('[data-testid="variant-chip"]').click();
await page.locator('[data-testid="variant-item"]').first().waitFor();
assert.ok((await page.locator('[data-testid="variant-item"]').count()) > 1);
await shot('after-components-popover');

await page.locator('[data-testid="edit-props"]').click();
await page.locator('[data-testid="prop-field"]').first().waitFor();
await page.locator('[data-testid="prop-field"]').first().fill('hello world');
await page.locator('[data-testid="prop-field"]').first().press('Enter');
await page.waitForTimeout(600);
await shot('after-components-edit');
await page.keyboard.press('Escape');
assert.equal((await page.locator('[data-testid="variant-chip"]').innerText()).trim(), 'Custom');
await shot('after-components-custom');

await page.locator('[data-testid="variant-chip"]').click();
await page.locator('[data-testid="edit-props"]').click();
await page.locator('[data-testid="reset-props"]').click();
await page.waitForTimeout(400);
assert.equal((await page.locator('[data-testid="variant-chip"]').innerText()).trim(), 'Default');

await panel.close();
process.exit(0);
