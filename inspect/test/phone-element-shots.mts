import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator } from '@playwright/test';
import { openPhone } from './phone-kit.mts';

const HERO = '<img id="hero" alt="" width="240" height="120" src="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27240%27 height=%27120%27%3E%3Crect width=%27240%27 height=%27120%27 fill=%27%23ff5100%27/%3E%3C/svg%3E" />';
const PAGE = 'src/routes/+page.svelte';
const withHero = (root: string) => writeFileSync(join(root, PAGE), readFileSync(join(root, PAGE), 'utf8').replace('<ArrowRight size={32} />', `${HERO}\n    <ArrowRight size={32} />`));
const { panel, page, shot, inPage, errors, screen, engine, root } = await openPhone(undefined, withHero);
const PAGE_FILE = join(root, PAGE);
const written = () => readFileSync(PAGE_FILE, 'utf8');
const TARGET_PX = 44;
const TITLE_RULE = /\.title\s*\{([^}]*)\}/;
const titleRule = () => TITLE_RULE.exec(written())?.[1] ?? '';
const WRITE_MS = 20_000;

const cdp = engine === 'chromium' ? await page.context().newCDPSession(page) : null;
const touchTap = (x: number, y: number) => page.touchscreen.tap(x, y);
const press = async (x: number, y: number) => (cdp ? cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }) : (await page.mouse.move(x, y), page.mouse.down()));
const slide = async (x: number, y: number) => (cdp ? cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }) : page.mouse.move(x, y, { steps: 6 }));
const lift = () => (cdp ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up());

const sheet = page.locator('[data-testid="phone-element"]');
const sheetBox = async () => (await sheet.boundingBox())!;

async function still(target: Locator) {
  await target.waitFor();
  let last = '';
  let steady = 0;
  while (steady < 3) {
    await page.waitForTimeout(120);
    const now = JSON.stringify(await target.boundingBox());
    steady = now === last ? steady + 1 : 0;
    last = now;
  }
}

async function waitFor(check: () => boolean, what: string) {
  const until = Date.now() + WRITE_MS;
  while (!check()) {
    assert.ok(Date.now() < until, `timed out waiting for ${what}; hero line: ${written().split('\n').find((line) => line.includes('hero'))?.slice(0, 120)}`);
    await page.waitForTimeout(200);
  }
}

const centre = (box: { x: number; y: number; width: number; height: number }) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

const title = inPage().locator('#title');
const titleBox = async () => (await title.boundingBox())!;
const clear = (sel: string) => page.locator(`[data-testid="${sel}"]`);

await tapEdit();
async function tapEdit() {
  await page.locator('[data-testid="phone-mode"]').tap();
  await page.waitForFunction(() => document.querySelector('[data-testid="phone-mode"]')?.getAttribute('aria-checked') === 'true');
}

assert.equal(await sheet.count(), 0, 'no sheet before something is selected');
const first = centre(await titleBox());
await touchTap(first.x, first.y);
await still(sheet);
assert.equal(await sheet.getAttribute('data-detent'), 'low', 'it opens low');
await shot('1-selected-low');

const low = await sheetBox();
assert.ok(low.y + low.height >= screen.height - 1, 'the sheet sits on the bottom edge');
assert.ok(low.height < screen.height * 0.5, `the low sheet leaves the page in view, got ${low.height}px`);
assert.equal(await clear('phone-text').inputValue(), 'Plan your launch in an afternoon', 'the sheet shows the text of the element');
assert.equal(await page.locator('[data-testid="right-bar"]').count(), 0, 'the right bar is not loaded');
assert.equal(await clear('phone-more-list').count(), 0, 'the full list is not loaded while low');

for (const id of ['phone-tile-colour', 'phone-tile-text', 'phone-tile-space', 'phone-element-close']) {
  const box = (await clear(id).boundingBox())!;
  assert.ok(box.width >= TARGET_PX - 1 && box.height >= TARGET_PX - 1, `${id} is a ${TARGET_PX} px target, got ${box.width}x${box.height}`);
}
const fontOf = (testid: string) => clear(testid).evaluate((el) => getComputedStyle(el).fontSize);
assert.equal(await fontOf('phone-text'), '16px', 'inputs are 16 px so iOS does not zoom');

await clear('phone-tile-colour').tap();
await clear('phone-control').waitFor();
await still(sheet);
await shot('2-colour');

const square = page.locator('[data-testid="phone-control"] .square');
const squareBox = (await square.boundingBox())!;
const was = titleRule();
assert.ok(!/(^|\s)color:/.test(was), 'the title has no colour of its own yet');
const peekAttr = () => page.evaluate(() => document.querySelector('[data-testid="phone-element"]')?.hasAttribute('data-peeking') ?? false);
async function neverPeeks(ms: number, what: string) {
  for (let waited = 0; waited < ms; waited += 50) {
    assert.equal(await peekAttr(), false, `${what}: the sheet never fades`);
    await page.waitForTimeout(50);
  }
}

await touchTap(squareBox.x + squareBox.width * 0.3, squareBox.y + squareBox.height * 0.4);
await neverPeeks(600, 'a tap on the colour area');
await shot('3a-tap-kept');

await press(squareBox.x + squareBox.width * 0.4, squareBox.y + squareBox.height * 0.4);
await slide(squareBox.x + squareBox.width * 0.7, squareBox.y + squareBox.height * 0.5);
await lift();
await neverPeeks(500, 'a quick drag');

const hue = page.locator('[data-testid="phone-control"] input[type=range]').first();
const hueBox = (await hue.boundingBox())!;
const hueWas = await hue.inputValue();
const ruleBefore = titleRule();
await press(hueBox.x + hueBox.width * 0.5, hueBox.y + hueBox.height / 2);
await slide(hueBox.x + hueBox.width * 0.5 + 2, hueBox.y + hueBox.height / 2 - 40);
await neverPeeks(500, 'a vertical scroll that starts on a slider');
await lift();
await page.waitForTimeout(600);
const hueNow = await hue.inputValue();
assert.equal(hueNow, hueWas, `a scroll does not change the value: ${hueWas} then ${hueNow}`);
assert.equal(titleRule(), ruleBefore, 'a scroll writes nothing');

for (let tries = 0; tries < 6 && titleRule() !== was; tries++) {
  await clear('phone-undo').tap();
  await page.waitForTimeout(1200);
}
assert.equal(titleRule(), was, 'the gesture checks leave the source as it was');

await press(squareBox.x + squareBox.width * 0.8, squareBox.y + squareBox.height * 0.3);
await slide(squareBox.x + squareBox.width * 0.5, squareBox.y + squareBox.height * 0.6);
await page.waitForFunction(() => document.querySelector('[data-testid="phone-element"]')?.hasAttribute('data-peeking'));
assert.equal(await clear('phone-tab-pages').count() ? await clear('phone-tab-pages').isVisible() : false, false, 'the floating bar is gone while a sheet is open');
await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-testid="phone-element"] .title-row')!).opacity === '0');
await shot('3-peek');
await lift();
await page.waitForFunction(() => !document.querySelector('[data-testid="phone-element"]')?.hasAttribute('data-peeking'));
await waitFor(() => /(^|\s)color:/.test(titleRule()), 'the colour in the source');
await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-testid="phone-element"] .title-row')!).opacity === '1');
const coloured = titleRule();

await clear('phone-back').tap();
await clear('phone-tile-text').tap();
await still(sheet);
const range = page.locator('[data-testid="phone-range-font-size"]');
await range.waitFor();
await shot('4-size');
const rangeBox = (await range.boundingBox())!;
assert.ok(rangeBox.height >= TARGET_PX - 1, `the size slider is a ${TARGET_PX} px target`);
await press(rangeBox.x + rangeBox.width * 0.1, rangeBox.y + rangeBox.height / 2);
await slide(rangeBox.x + rangeBox.width * 0.3, rangeBox.y + rangeBox.height / 2);
await lift();
await waitFor(() => !/font-size:\s*48px/.test(titleRule()), 'the new size in the source');
assert.match(titleRule(), /font-size:\s*\d+px/, 'the size is written as a length');

const typed = page.locator('[data-testid="phone-control"] [data-row="font-size"] .field input');
await typed.fill('33');
await typed.press('Enter');
await waitFor(() => /font-size:\s*33px/.test(titleRule()), 'the typed size with its unit');

await clear('phone-back').tap();
const text = clear('phone-text');
await text.fill('Ship it today');
await text.blur();
await waitFor(() => written().includes('Ship it today'), 'the new text in the source');
assert.ok(!written().includes('Plan your launch in an afternoon'), 'the old text is gone from the source');

for (const [done, step] of [[() => written().includes('Ship it today'), 'text'], [() => /font-size:\s*33px/.test(titleRule()), 'typed size'], [() => /font-size:\s*\d+px/.test(titleRule()) && !/font-size:\s*48px/.test(titleRule()), 'size'], [() => titleRule() === coloured, 'colour']] as const) {
  assert.ok(done(), `before undoing the ${step}`);
  await page.waitForFunction(() => !(document.querySelector('[data-testid="phone-undo"]') as HTMLButtonElement | null)?.disabled);
  await clear('phone-undo').tap();
  await page.waitForTimeout(1500);
}
await waitFor(() => titleRule() === was, 'undo of all three');
assert.ok(written().includes('Plan your launch in an afternoon'), 'undo brought the text back');
await page.waitForFunction(() => !(document.querySelector('[data-testid="phone-redo"]') as HTMLButtonElement | null)?.disabled);
await shot('5-after-undo');

await page.goBack();
await page.waitForTimeout(500);
assert.equal(await sheet.count(), 0, 'the back gesture closes the element sheet');
assert.equal(await page.locator('[data-testid="phone-mode"]').getAttribute('aria-checked'), 'true', 'back leaves edit mode as it is');

const TILES_OF: [string, string, string[]][] = [['#cta', 'button', ['colour', 'text', 'size', 'space', 'corners']], ['#hero', 'image', ['image', 'size', 'corners']], ['#pricing', 'section', ['colour', 'size', 'space', 'corners']]];
for (const [selector, name, tiles] of TILES_OF) {
  await inPage().locator(selector).scrollIntoViewIfNeeded();
  const spot = centre((await inPage().locator(selector).boundingBox())!);
  await touchTap(spot.x, spot.y - (name === 'section' ? 0 : 0));
  await still(sheet);
  await page.waitForTimeout(600);
  const shown = await sheet.locator('.tile').evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')!.replace('phone-tile-', '')));
  assert.deepEqual(shown, tiles, `a ${name} shows what matters for it`);
  await shot(`10-${name}`);
  await page.goBack();
  await page.waitForTimeout(400);
}

async function pickAndOpen(selector: string, tile: string) {
  await inPage().locator(selector).scrollIntoViewIfNeeded();
  const spot = centre((await inPage().locator(selector).boundingBox())!);
  await touchTap(spot.x, spot.y);
  await still(sheet);
  await clear(`phone-tile-${tile}`).tap();
  await clear('phone-control').waitFor();
  await still(sheet);
}

await pickAndOpen('#hero', 'image');
await clear('phone-image').waitFor();
await shot('11-image');
await clear('phone-photo-alt').fill('A red block');
await clear('phone-photo-alt').press('Enter');
await waitFor(() => written().includes('alt="A red block"'), 'the description in the source');
await clear('phone-photo-project').tap();
await clear('phone-photo-list').waitFor();
await shot('12-from-project');
await page.goBack();
await page.waitForTimeout(400);

await pickAndOpen('#docs', 'link');
await clear('phone-link').waitFor();
await page.waitForFunction(() => (document.querySelector('[data-testid="phone-link-address"]') as HTMLInputElement | null)?.value === '#docs');
await shot('13-link');
await clear('phone-link-pages').getByText('about', { exact: true }).tap();
await waitFor(() => written().includes('href="/about"'), 'the chosen page in the source');
await shot('13b-link-chosen');
await clear('phone-link-address').fill('https://example.com');
await clear('phone-link-address').press('Enter');
await waitFor(() => written().includes('href="https://example.com"'), 'the outside address in the source');
await clear('phone-link-address').blur();
await page.goBack();
await page.waitForTimeout(400);

for (const tile of ['size', 'space', 'corners']) {
  await pickAndOpen('#cta', tile);
  const ranges = await clear('phone-control').locator('input[type=range]').count();
  assert.ok(ranges >= 1, `${tile} has a slider`);
  const slider = (await clear('phone-control').locator('input[type=range]').first().boundingBox())!;
  assert.ok(slider.height >= TARGET_PX - 1, `the ${tile} slider is a ${TARGET_PX} px target`);
  if (tile === 'space') {
    await clear('phone-each-side').tap();
    assert.equal(await clear('phone-control').locator('input[type=range]').count(), 5, 'four sides and the gap');
    await shot('14b-each-side');
  }
  await shot(`14-${tile}`);
  await page.goBack();
  await page.waitForTimeout(400);
}
await inPage().locator('html').evaluate('window.scrollTo(0, 0)');
await inPage().locator('html').evaluate('window.scrollTo(0, 420)');
await page.waitForTimeout(500);
const docs = inPage().locator('#docs');
const lower = centre((await docs.boundingBox())!);
await touchTap(lower.x, lower.y);
await still(sheet);
await page.waitForTimeout(800);
await shot('6-scrolled-into-view');
const aboveSheet = (await sheetBox()).y;
const docsBox = (await docs.boundingBox())!;
assert.ok(docsBox.y + docsBox.height <= aboveSheet, `the selected element sits above the sheet: ends ${docsBox.y + docsBox.height}, sheet starts ${aboveSheet}`);
assert.equal(await clear('phone-text').inputValue(), 'Read docs', 'the sheet follows the new selection');

const grip = centre((await clear('phone-element-grip').boundingBox())!);
await press(grip.x, grip.y);
await slide(grip.x, grip.y - 260);
await lift();
await page.waitForFunction(() => document.querySelector('[data-testid="phone-element"]')?.getAttribute('data-detent') === 'tall');
await still(sheet);
await clear('phone-more-list').waitFor();
await shot('7-tall');
const folds = await page.locator('[data-testid^="phone-fold-"]').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
assert.ok(folds.length >= 4 && folds.every((h) => h >= 48), `groups are 48 px rows, got ${folds}`);
assert.equal(await sheet.getByText('Min W').count(), 0, 'no desktop abbreviations in the phone list');
await clear('phone-fold-size').tap();
await clear('phone-limits').waitFor();
await shot('7b-size-fold');
await clear('phone-fold-size').tap();
assert.ok((await sheetBox()).height > screen.height * 0.7, 'the tall sheet covers most of the screen');
const gripTall = centre((await clear('phone-element-grip').boundingBox())!);
await press(gripTall.x, gripTall.y);
await slide(gripTall.x, gripTall.y + 260);
await lift();
await page.waitForFunction(() => document.querySelector('[data-testid="phone-element"]')?.getAttribute('data-detent') === 'low');

const second = centre((await docs.boundingBox())!);
await touchTap(second.x, second.y);
await clear('phone-done').waitFor();
await still(clear('phone-done-bar'));
await shot('8-writing');
await page.waitForTimeout(600);
const writing = (await docs.boundingBox())!;
const barTop = (await clear('phone-done-bar').boundingBox())!.y;
const frameTop = (await clear('app-frame').boundingBox())!.y;
const middle = (frameTop + barTop) / 2;
assert.ok(Math.abs(writing.y + writing.height / 2 - middle) < 80, `the text being written sits in the middle of what is left, at ${writing.y + writing.height / 2} of ${middle}`);
assert.equal(await clear('text-edit-hint').count(), 0, 'no desktop hint while writing');
const bar = (await clear('phone-done-bar').boundingBox())!;
assert.ok(bar.y + bar.height <= screen.height + 1 && bar.height >= TARGET_PX, 'the done bar is on screen');
await page.keyboard.type('Docs for you');
await clear('phone-done').tap();
await waitFor(() => written().includes('Docs for you'), 'the typed text in the source');
await clear('phone-element').waitFor();
await shot('9-done');

assert.deepEqual(errors, [], 'no page errors');
await panel.close();
console.log('phone element ok');
