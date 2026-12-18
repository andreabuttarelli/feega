import assert from 'node:assert/strict';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS!;
const panel = await openPanel(process.env.INSPECT_APP_ROOT!);
const { page } = panel;
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${process.env.TAG}-${name}.png`) });
const main = page.locator('main');
const onPageEditor = async () => {
  const cls = (await main.getAttribute('class')) ?? '';

  return cls.includes('flows') && cls.includes('paged');
};

await page.waitForTimeout(4000);
assert.ok(await onPageEditor(), 'startup lands on the page editor');
await shot('1-startup');

const heading = page.frameLocator('[data-testid=pages-canvas] iframe').first().locator('h1').first();
await heading.waitFor({ timeout: 30_000 });
await heading.click();
await page.waitForTimeout(800);
await shot('2-select');

await heading.dblclick();
await page.keyboard.type(' edited');
await page.waitForTimeout(500);
await shot('3-edit-text');
await page.keyboard.press('Escape');

await page.locator('[data-testid=components-tab]').click();
await page.getByText('Benefits', { exact: true }).locator('visible=true').first().click();
await page.waitForTimeout(3500);
assert.ok(!(await onPageEditor()), 'component focus is not the page editor');
await shot('4-component-focus');

await page.locator('[data-testid=layers-tab]').click();
await page.waitForTimeout(7000);
assert.ok(await onPageEditor(), 'Pages tab returns to the page editor');
await shot('5-components-to-pages');

await page.locator('[data-testid=components-tab]').click();
await page.getByText('Benefits', { exact: true }).locator('visible=true').first().click();
await page.waitForTimeout(3000);
await page.locator('[data-testid=layers-tab]').click();
await page.getByText('about', { exact: true }).locator('visible=true').first().click();
await page.waitForTimeout(2500);
assert.ok(await onPageEditor(), 'picking a page opens the page editor');
await shot('6-pick-page-after-focus');

await panel.close();
process.exit(0);
