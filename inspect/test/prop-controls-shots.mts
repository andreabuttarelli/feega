import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS!;
mkdirSync(SHOTS, { recursive: true });

const TALL = { width: 1440, height: 2600 };
const SETTLE_MS = 800;

const panel = await openPanel(process.env.INSPECT_APP_ROOT!);
const { page, frame } = panel;
const inFocus = frame.frameLocator('#feega-focus');
const section = page.locator('[data-testid=component-props]');
const row = (name: string) => section.locator(`[data-row=${name}]`);
const shot = async (name: string) => {
  await page.waitForTimeout(SETTLE_MS);
  await section.screenshot({ path: join(SHOTS, `${name}.png`) });
};

await panel.pickAt('article');
await page.waitForTimeout(500);
await page.keyboard.press('f');
await inFocus.locator('article').first().waitFor({ timeout: 15000 });
await row('title').waitFor({ timeout: 15000 });
await page.setViewportSize(TALL);
await page.waitForTimeout(SETTLE_MS);

const widgets: Record<string, string> = { title: 'text', description: 'textarea', count: 'stepper', opacity: 'slider', progress: 'slider', radius: 'slider', featured: 'toggle', tone: 'segmented', variant: 'dropdown', align: 'segmented', accent: 'swatch', cover: 'image', href: 'link', fontFamily: 'font', launch: 'date', tags: 'list', items: 'list', author: 'group', children: 'content' };
for (const [name, widget] of Object.entries(widgets)) {
  assert.equal(await row(name).getAttribute('data-widget'), widget, `${name} is a ${widget}`);
}
assert.equal(await section.locator('[data-row=debug]').count(), 0, 'a hidden prop is not shown');
assert.equal(await section.locator('[data-row=onSelect]').count(), 0, 'a handler is not a row');
assert.match(await section.locator('[data-testid=prop-handlers]').innerText(), /handled in code/);
await shot('1-every-control');

await row('tone').locator('[role=radio]').nth(0).click();
await page.waitForTimeout(500);
assert.match(await inFocus.locator('article').first().getAttribute('class')!, /\bsm\b/, 'the segmented pick reaches the preview');

const radius = row('radius').locator('input[type=range]');
await radius.fill('30');
await page.waitForTimeout(500);
assert.equal(await inFocus.locator('article').first().evaluate((el) => getComputedStyle(el).borderRadius), '30px', 'the slider reaches the preview');

await row('items').locator('[data-testid=list-add]').click();
await row('author').locator('button[aria-expanded]').click().catch(() => undefined);
await page.waitForTimeout(400);
await shot('2-list-and-group');
assert.ok((await row('items').locator('[data-testid=list-item]').count()) >= 2, 'a list item was added');

await row('cover').locator('[data-testid=image-assets] button').first().waitFor({ timeout: 5000 });
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(SHOTS, '3-editor-with-preview.png') });
await page.setViewportSize(TALL);

await row('accent').locator('button.colour-swatch').first().click();
await page.waitForTimeout(600);
await page.screenshot({ path: join(SHOTS, '4-colour-picker.png'), clip: { x: 700, y: 0, width: 740, height: 900 } });
await page.keyboard.press('Escape');

await row('tone').locator('[data-testid=prop-reset]').waitFor({ timeout: 3000 });
await row('tone').locator('[data-testid=prop-reset]').click();
await page.waitForTimeout(500);
assert.equal(await row('tone').locator('[data-testid=prop-reset]').count(), 0, 'reset clears the edited mark');
await shot('5-after-reset');

await panel.close();
process.exit(0);
