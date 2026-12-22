import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DARK, openPanel } from './harness.mts';

const ROOT = process.env.PROJECT!;
const OUT = process.env.SHOTS_DIR!;
const PAGE = join(ROOT, 'src/pages/Home.tsx');
const STYLE = join(ROOT, 'src/pages/Home.module.css');
const SETTLE_MS = 6000;
const WRITE_MS = 4000;
const PADDING = '37';
const original = readFileSync(PAGE, 'utf8');

const panel = await openPanel(ROOT, DARK, undefined, undefined, { opensOnFlows: true });
const { page } = panel;
await page.locator('[data-testid=page-row]').first().waitFor({ timeout: 120_000 });
await page.waitForTimeout(SETTLE_MS);
await page.locator('[data-testid=page-row]').first().click();
const frame = page.locator('[data-testid=canvas-frame] iframe.shown').first();
await frame.waitFor({ state: 'attached', timeout: 60_000 });
await page.waitForTimeout(SETTLE_MS);

const content = frame.contentFrame();
const title = content.locator('h1').first();
const box = (await title.boundingBox())!;
await page.mouse.click(box.x + 10, box.y + box.height / 2);
await page.waitForTimeout(1500);
const field = page.locator('[data-row="padding"] input').first();
await field.waitFor({ timeout: 8000 });
assert.ok(true, 'selection opens the properties bar');
await field.fill(PADDING);
await field.press('Enter');
await page.waitForTimeout(WRITE_MS);
const written = readFileSync(PAGE, 'utf8');
assert.notEqual(written, original, 'the edit landed in the source');
assert.ok(readFileSync(STYLE, 'utf8').includes(PADDING), 'the style file holds the new value');
const live = await content.locator('h1').first().evaluate((el) => getComputedStyle(el).paddingLeft);
assert.equal(live, `${PADDING}px`, 'the page shows the edit through HMR');

writeFileSync(PAGE, original.replace('Acme makes things', 'Acme makes more'));
await page.waitForTimeout(WRITE_MS);
assert.ok((await content.locator('h1').first().textContent())?.includes('more'), 'HMR shows a source change');
writeFileSync(PAGE, original);
existsSync(STYLE) && rmSync(STYLE);
await page.screenshot({ path: join(OUT, 'old-plugin-edit.png') });
console.log('PASS');
process.exit(0);
