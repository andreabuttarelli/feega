import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS!;
const PREFIX = process.env.PREFIX ?? 'seo';
const root = process.env.INSPECT_APP_ROOT!;
const HOME_FILE = process.env.HOME_FILE!;
const OTHER_ROUTE = process.env.OTHER_ROUTE ?? '/about';
const OTHER_FILE = process.env.OTHER_FILE!;
const IMAGE = process.env.IMAGE!;
const TITLE = 'Northwind Coffee, roasted small';
const DESCRIPTION = 'Small batch coffee roasted every week and shipped to your door.';
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(root);
const { page } = panel;
const wait = (ms: number) => page.waitForTimeout(ms);
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${PREFIX}-${name}.png`) });
const source = (file: string) => readFileSync(join(root, file), 'utf8');
const field = (key: string) => page.locator(`[data-testid=seo-${key}]`).first();

await wait(4000);
await page.locator('[data-testid=seo-panel]').first().waitFor({ timeout: 60000 });
await wait(1500);
await shot('01-design-page-seo');

await field('title').fill(TITLE);
await field('title').blur();
await wait(2500);
console.log(`${HOME_FILE} after title:\n${source(HOME_FILE)}`);
assert.ok(source(HOME_FILE).includes(TITLE), 'title reached the source');
await shot('02-title-written');

await field('description').fill(DESCRIPTION);
await field('description').blur();
await wait(2500);
assert.ok(source(HOME_FILE).includes(DESCRIPTION), 'description reached the source');

await field('title').fill(`${TITLE} and shipped fresh to every door in the whole country`);
await wait(400);
console.log('count hint:', await page.locator('[data-testid=seo-count-title]').innerText());
await shot('03-length-hint');
await field('title').fill(TITLE);
await field('title').blur();
await wait(1500);

await page.locator('[data-testid=seo-file]').first().setInputFiles(IMAGE);
await wait(3000);
console.log('image field:', await field('image').inputValue());
assert.ok((await field('image').inputValue()).length > 0, 'uploaded image address saved');
console.log(`${HOME_FILE} after image:\n${source(HOME_FILE)}`);
await shot('04-social-image');

await page.locator('[data-testid=seo-toggle-advanced]').first().click();
await field('canonical').fill('https://northwind.coffee/');
await field('canonical').blur();
await wait(2000);
await page.locator('[data-testid=seo-noindex]').check();
await wait(2500);
console.log(`${HOME_FILE} final:\n${source(HOME_FILE)}`);
await shot('05-canonical-noindex');

await page.locator('[data-mode=cms]').click();
await page.locator('[data-testid=collections-bar]').waitFor();
await wait(2500);
await page.locator(`[data-testid=collection-page][data-page="${OTHER_ROUTE}"]`).click();
await page.locator('[data-testid=seo-form]').waitFor({ timeout: 30000 });
await wait(2500);
await page.locator('[data-testid=seo-form]').scrollIntoViewIfNeeded();
await shot('06-cms-page-form');
console.log('inherited badges:', await page.locator('[data-testid=seo-form] .badge').allInnerTexts());

const about = page.locator('[data-testid=seo-form] [data-testid=seo-description]');
await about.fill('About the people who roast the coffee.');
await about.blur();
await wait(2500);
console.log(`${OTHER_FILE} after description:\n${source(OTHER_FILE)}`);
await page.locator('[data-testid=seo-form]').scrollIntoViewIfNeeded();
await shot('07-cms-edit');
await panel.close?.();
process.exit(0);
