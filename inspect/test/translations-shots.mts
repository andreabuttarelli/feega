import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS!;
const PREFIX = process.env.PREFIX ?? 'view';
const root = process.env.INSPECT_APP_ROOT!;
const HEADING = process.env.HEADING ?? 'h1';
const MESSAGES = process.env.MESSAGES ?? 'messages';
const TITLE_KEY = process.env.TITLE_KEY ?? 'Hero.title';
const MISSING_KEY = process.env.MISSING_KEY ?? 'Hero.cta';
const EDITED = 'Titolo dalla tabella';

const panel = await openPanel(root);
const { page, frame } = panel;
const wait = (ms: number) => page.waitForTimeout(ms);
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${PREFIX}-${name}.png`) });
const file = (locale: string) => readFileSync(join(root, MESSAGES, `${locale}.json`), 'utf8');
const heading = () => frame.locator(HEADING).first().innerText();
const row = (key: string) => page.locator(`[data-testid=translations-row][data-key="${key}"]`);

await wait(4000);
await page.locator('[data-testid=locale-switch]').waitFor({ timeout: 60000 });
await page.locator('[data-testid=locale-switch]').click();
await page.locator('[data-testid=locale-item][data-locale=it]').click();
await wait(5000);

const box = (await frame.locator(HEADING).first().boundingBox())!;
await page.mouse.move(box.x + 8, box.y + 8);
await wait(1200);
console.log('hover badge:', await page.locator('[data-testid=translation-badge]').allInnerTexts());
await shot('01-hover-badge');

await page.mouse.click(box.x + 8, box.y + 8);
await page.locator('[data-testid=translation]').waitFor({ timeout: 20000 });
await wait(600);
console.log('badges after pick:', await page.locator('[data-testid=translation-badge]').allInnerTexts());
await shot('02-selected-badge');

await page.locator('button[data-testid=translation-badge]').click();
await page.locator('[data-testid=translations]').waitFor();
await wait(800);
console.log('columns:', await page.locator('[data-testid=translations-head]').allInnerTexts());
console.log('rows:', await page.locator('[data-testid=translations-row]').count());
console.log('selected row:', await page.locator('[data-testid=translations-row].on').getAttribute('data-key'));
assert.equal(await page.locator('[data-testid=translations-row].on').getAttribute('data-key'), TITLE_KEY);
await shot('03-table');

const missing = await page.locator('[data-testid=translations-cell][data-missing=true]').count();
console.log('missing cells:', missing);
assert.ok(missing > 0);
await page.locator('[data-testid=translations-filter] button', { hasText: 'missing' }).click();
await wait(300);
console.log('rows when missing:', await page.locator('[data-testid=translations-row]').count());
await shot('04-missing-filter');
await page.locator('[data-testid=translations-filter] button', { hasText: 'all' }).click();

await page.locator('[data-testid=translations-columns]').click();
await page.locator('[data-testid=column-toggle][data-locale=de]').click();
await wait(300);
await shot('05-columns-menu');
console.log('columns after hiding de:', await page.locator('[data-testid=translations-head]').allInnerTexts());
await page.locator('[data-testid=column-left]').nth(1).click();
await wait(300);
console.log('columns after moving:', await page.locator('[data-testid=translations-head] .code').allInnerTexts());
await page.locator('[data-testid=column-toggle][data-locale=de]').click();
await page.locator('[data-testid=translations-columns]').click();

await page.locator('[data-testid=translations-search]').fill('prezzi');
await wait(300);
console.log('rows for search:', await page.locator('[data-testid=translations-row]').count());
await shot('06-search');
await page.locator('[data-testid=translations-search]').fill('');
await wait(300);

const titleCell = row(TITLE_KEY).locator('[data-locale=it] [data-testid=template-text]').first();
await titleCell.fill(EDITED);
await titleCell.blur();
await wait(5000);
console.log('it file has the edit:', file('it').includes(EDITED), '| en untouched:', !file('en').includes(EDITED));
assert.ok(file('it').includes(EDITED));
console.log('preview heading:', await heading());
await shot('07-after-edit');

const gap = row(MISSING_KEY).locator('[data-locale=it] [data-testid=template-text]').first();
await gap.fill('Inizia ora');
await gap.blur();
await wait(2500);
console.log('missing key written:', file('it').includes('Inizia ora'));
assert.ok(file('it').includes('Inizia ora'));
await shot('08-filled-missing');

await page.setViewportSize({ width: 430, height: 860 });
await wait(1200);
await shot('09-narrow');
await page.setViewportSize({ width: 1440, height: 900 });
await wait(800);

await page.locator('[data-testid=translations-close]').click();
await wait(500);
console.log('panel closed:', (await page.locator('[data-testid=translations]').count()) === 0, '| selection kept:', await page.locator('[data-testid=translation]').count());
await shot('10-closed');
await panel.close();
