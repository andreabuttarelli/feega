import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(APP);
const { page } = panel;
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const talkButton = page.locator('[data-testid=talk-button]');
const dot = page.locator('[data-testid=talk-dot]');

await page.locator('[data-testid="layers-tab"]').click();
await page.locator('[data-testid="page-row"]').first().waitFor();
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid="pages-canvas"]').waitFor();
await page.waitForFunction(() => document.querySelectorAll('[data-testid="canvas-frame"]').length >= 1, undefined, { timeout: 90_000 });
await page.keyboard.press('0');
await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="canvas-frame"] iframe')].some((f) => f.getAttribute('data-ready') === 'true'), undefined, { timeout: 90_000 });
await page.waitForTimeout(2500);

const firstFrame = page.frameLocator('[data-testid="canvas-frame"] iframe').first().locator('h1, h2, p, a').first();
const first = (await firstFrame.boundingBox())!;
await page.mouse.click(first.x + first.width / 2, first.y + first.height / 2);
await page.waitForTimeout(1200);
await page.keyboard.press('Escape');
await page.locator('[data-testid=frame-edit]').first().click({ force: true });
await page.waitForTimeout(6000);

const inFrame = (selector: string) => page.frameLocator('[data-testid="canvas-frame"] iframe').first().locator(selector).first();
const clickIn = async (selector: string) => {
  const box = (await inFrame(selector).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};

assert.equal((await talkButton.innerText()).trim(), 'Talk', 'the button says Talk');
assert.ok(await page.locator('[data-testid=ask-agent-bar]').isVisible(), 'Ask agent sits beside Talk');
await shot('3a-talk-idle');

await talkButton.click();
await dot.waitFor({ timeout: 10_000 });
await clickIn('h1');
await page.waitForTimeout(1500);
await page.locator('[data-testid=talk-live]').waitFor({ timeout: 5000 });
assert.match(await page.locator('[data-testid=talk-live]').innerText(), /^make/, 'the words show while recording');
await page.waitForTimeout(1500);
await shot('3b-talk-recording');
assert.match(await page.locator('[data-testid=talk-timer]').innerText(), /^0:0\d$/, 'the timer runs');

await page.keyboard.press('Escape');
await dot.waitFor({ state: 'detached', timeout: 5000 });
await page.waitForTimeout(500);
assert.equal(panel.talkSent.length, 0, 'Esc cancels and sends nothing');

await talkButton.click();
await dot.waitFor({ timeout: 10_000 });
await clickIn('h1');
await page.waitForTimeout(800);
await talkButton.click();
await page.waitForFunction(() => true);
const started = Date.now();
while (panel.talkSent.length === 0 && Date.now() - started < 10_000) {
  await page.waitForTimeout(200);
}
assert.equal(panel.talkSent.length, 1, 'one message goes to the Designer');
console.log(panel.talkSent[0]);
assert.match(panel.talkSent[0], /selection then: h1/);
assert.match(panel.talkSent[0], /\.feega\/talks\//);
assert.ok([...panel.talkFiles.keys()].some((path) => path.endsWith('timeline.json')), 'the timeline is stored');
await panel.close();
