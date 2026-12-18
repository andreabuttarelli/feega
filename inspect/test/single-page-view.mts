import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS ?? '/tmp/spv';
const TAG = process.env.TAG ?? 'run';
const PAGE_WAIT_MS = 90_000;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(process.env.INSPECT_APP_ROOT!);
const { page } = panel;
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const liveFrames = () => page.locator('[data-testid=app-frame]').count();
const cardFrame = page.frameLocator('[data-testid=pages-canvas] [data-key$="::desktop"] iframe').first();
const cardReady = () => page.waitForFunction(() => [...document.querySelectorAll('[data-testid="canvas-frame"] iframe')].some((f) => f.getAttribute('data-ready') === 'true'), undefined, { timeout: PAGE_WAIT_MS });

await cardReady();
await page.waitForTimeout(1500);
assert.equal(await liveFrames(), 0, 'no hidden page iframe behind the canvas');
await shot('1-open');

const heading = cardFrame.locator('h1').first();
await heading.waitFor({ timeout: PAGE_WAIT_MS });
await heading.click();
await page.waitForTimeout(800);
await shot('2-select');
const inputs = await page.locator('[data-testid=right-bar] input').evaluateAll((all) => all.map((i) => (i as HTMLInputElement).value));
console.log('inputs', inputs);
const fontSize = page.locator('[data-testid=right-bar] input').nth(inputs.indexOf('48'));
await fontSize.fill('60');
await fontSize.press('Enter');
await page.waitForTimeout(1500);
assert.equal(await heading.evaluate((el) => getComputedStyle(el).fontSize), '60px', 'style edit reaches the frame');
await shot('3-style');

await heading.dblclick();
await page.keyboard.type(' edited');
await page.waitForTimeout(500);
await shot('4-text-edit');
await page.keyboard.press('Enter');
await page.waitForTimeout(1500);
console.log('text after edit', await heading.innerText());

await page.locator('[data-testid=ask-agent]').first().click();
await page.waitForTimeout(800);
await shot('5-ask-agent');
await page.keyboard.press('Escape');

await page.locator('[data-testid=page-play]').click();
await page.locator('[data-testid=play-view]').waitFor();
await page.waitForTimeout(2000);
await shot('6-play');
await page.locator('[data-testid=play-exit]').click();
await page.waitForTimeout(800);
assert.equal(await liveFrames(), 0, 'still no hidden page iframe after play');

await page.locator('[data-testid="layers-tab"]').click();
await page.locator('[data-testid="page-row"][data-route="/about"]').click();
await page.waitForFunction(() => document.querySelector('[data-testid="canvas-frame"][data-key="/about::desktop"] iframe[data-ready="true"]'), undefined, { timeout: PAGE_WAIT_MS });
await page.waitForTimeout(2000);
await page.locator('[data-testid=pages-canvas]').click({ position: { x: 5, y: 5 } });
await page.keyboard.press('Meta+BracketLeft');
await page.waitForTimeout(3000);
await shot('7-back');
console.log('address after back', await page.locator('[data-testid=page-address]').first().innerText().catch(() => 'n/a'));
await page.keyboard.press('Meta+BracketRight');
await page.waitForTimeout(3000);
await shot('8-forward');
const dots = page.locator('[data-testid=check-dot]');
console.log('badges', await dots.count());
if ((await dots.count()) > 0) {
  await dots.first().click();
  await page.waitForTimeout(500);
  assert.ok(await page.locator('[data-testid=check-popover]').count() > 0, 'badge opens its popover');
  await shot('9-badge');
}

await panel.close();
process.exit(0);
