import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS!;
const PREFIX = process.env.PREFIX ?? 'cms-i18n';
const root = process.env.INSPECT_APP_ROOT!;
const MESSAGES = process.env.MESSAGES ?? 'messages';
const SETTLE_MS = 5000;
const EDITED = 'Titolo dal CMS';
const SIBLING = 'Plan it from the CMS';

const panel = await openPanel(root);
const { page, frame } = panel;
const wait = (ms: number) => page.waitForTimeout(ms);
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${PREFIX}-${name}.png`) });
const file = (locale: string) => readFileSync(join(root, MESSAGES, `${locale}.json`), 'utf8');
const texts = (testid: string) => page.locator(`[data-testid=${testid}]`).allInnerTexts();

await wait(SETTLE_MS);
await page.locator('[data-mode=cms]').click();
await wait(SETTLE_MS);
await shot('00-probe');
await page.locator('[data-testid=locale-switch]').waitFor({ timeout: 20000 });
await wait(SETTLE_MS);
console.log('pages listed:', await texts('collection-page'));
await shot('01-cms-english');

await page.locator('[data-testid=locale-switch]').click();
await page.locator('[data-testid=locale-item][data-locale=it]').click();
await wait(SETTLE_MS);
console.log('active locale:', await page.locator('[data-testid=locale-current]').innerText());
console.log('form locale tags:', await texts('field-locale'));
await shot('02-cms-italian');

const first = page.locator('[data-field-at]').first();
await first.locator('details.siblings summary').click();
await shot('03-other-languages');
const sibling = first.locator('[data-testid=sibling-input][data-locale=en]');
console.log('english sibling:', await sibling.inputValue());
await sibling.fill(SIBLING);
await sibling.blur();
await wait(2500);
assert.ok(file('en').includes(SIBLING), 'sibling edit lands in the en file');
assert.ok(!file('it').includes(SIBLING), 'it file untouched by the sibling edit');

const input = first.locator('input.input').first();
await input.fill(EDITED);
await input.blur();
await wait(SETTLE_MS);
assert.ok(file('it').includes(EDITED), 'active-language edit lands in the it file');
assert.ok(!file('en').includes(EDITED), 'en file untouched by the it edit');
await shot('04-after-edits');

const PAGE = join(root, process.env.PAGE ?? 'app/[locale]/page.tsx');
const priceLine = () => readFileSync(PAGE, 'utf8').split('\n').filter((l) => l.includes('data-price'));
const template = page.locator('[data-testid=template-input] [data-testid=template-text]').last();
await template.fill(', bentornato su Feega');
await template.blur();
await wait(SETTLE_MS);
console.log('it template line:', file('it').split('\n').filter((l) => l.includes('{name}')));
await shot('05-template-in-form');

const price = page.locator('[data-field-at]').filter({ hasText: 'price' }).locator('input.input');
await price.fill('49.9');
await price.blur();
await wait(SETTLE_MS);
console.log('source price line:', priceLine());
await shot('06-format-edited-in-form');

await page.locator('[data-mode=design]').click();
await wait(1500);
const box = await frame.locator('[data-price]').first().boundingBox();
await page.mouse.click(box!.x + 6, box!.y + 6);
await page.locator('[data-testid=format]').waitFor({ timeout: 20000 });
console.log('right bar format:', await page.locator('[data-testid=format-what]').innerText());
await shot('07-right-bar-format');
const currency = page.locator('[data-testid=format-field][data-name=currency]');
await currency.fill('USD');
await currency.blur();
await wait(SETTLE_MS);
console.log('after currency:', priceLine());
await shot('08-currency-edited');

const dbox = await frame.locator('[data-date]').first().boundingBox();
await page.mouse.click(dbox!.x + 6, dbox!.y + 6);
await wait(1500);
await shot('09-date-fields');
await panel.close();
