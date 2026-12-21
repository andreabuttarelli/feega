import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const OUT = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = process.env.FIXTURE_MODULES ?? fileURLToPath(new URL('../../node_modules', import.meta.url));
const root = mkdtempSync(join(tmpdir(), 'single-view-'));
mkdirSync(OUT, { recursive: true });
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.setViewportSize({ width: 1700, height: 1000 });
const ready = () => page.waitForFunction(() => document.querySelector('[data-testid="canvas-frame"] iframe[data-ready="true"]'), undefined, { timeout: 90_000 });
const shot = (name: string) => page.screenshot({ path: join(OUT, `${name}.png`) });
const SWITCH_PAD_PX = 8;
const switchShot = async (name: string) => {
  const box = (await page.locator('[data-testid=page-mode]').boundingBox())!;
  await page.screenshot({ path: join(OUT, `${name}.png`), clip: { x: box.x - SWITCH_PAD_PX, y: 0, width: box.width + 2 * SWITCH_PAD_PX + 120, height: 56 } });
};
const chooseDevice = async (label: string) => {
  await page.locator('[data-testid=device-button]').click();
  await page.locator('.device-row').filter({ has: page.getByText(label, { exact: true }) }).first().click();
  await page.waitForTimeout(3500);
};
const scrollOver = async (dy: number) => {
  const box = (await page.locator('[data-testid=canvas-frame]').first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, dy);
  await page.waitForTimeout(900);
};
const outlineFollows = async (el: ReturnType<typeof page.locator>) => {
  const a = (await page.locator('[data-testid=pick-outline]').first().boundingBox())!;
  const b = (await el.boundingBox())!;
  console.log('outline', a, 'element', b);
  assert.ok(Math.abs(a.y - b.y) < 4 && Math.abs(a.x - b.x) < 4, 'outline sits on the element');
};

await ready();
await page.waitForTimeout(4000);
await shot('1-canvas');
await switchShot('1b-switch-canvas');

await page.locator('[data-testid=page-mode-single]').click();
await page.waitForTimeout(5000);
assert.equal(await page.locator('[data-testid=canvas-frame]').count(), 1, 'one frame');
const shell = (await page.locator('[data-testid=pages-canvas]').boundingBox())!;
const frameBox = (await page.locator('[data-testid=canvas-frame]').first().boundingBox())!;
console.log('shell', shell, 'frame', frameBox);
assert.ok(Math.abs(frameBox.width - shell.width) < 1 && frameBox.x === shell.x, 'full width at 100%');
assert.equal(await page.locator('[data-testid=pages-canvas]').getAttribute('data-scale'), '1');
await shot('2-full-size-bars-open');
await switchShot('2b-switch-single');

const card = page.frameLocator('[data-testid=pages-canvas] iframe').first();
const heading = card.locator('h1').first();
await heading.waitFor({ timeout: 30_000 });
await scrollOver(60);
await heading.click();
await page.waitForTimeout(800);
await outlineFollows(heading);
await scrollOver(80);
await outlineFollows(heading);
await shot('3-full-size-selected-scrolled');

const inputs = await page.locator('[data-testid=right-bar] input').evaluateAll((all) => all.map((i) => (i as HTMLInputElement).value));
const at = inputs.findIndex((v) => /^\d+$/.test(v) && Number(v) >= 30);
const sizeInput = page.locator('[data-testid=right-bar] input').nth(at);
await sizeInput.fill('64');
await sizeInput.press('Enter');
await page.waitForTimeout(1500);
assert.equal(await heading.evaluate((el) => getComputedStyle(el).fontSize), '64px', 'edit lands in the full size frame');
await sizeInput.fill('48');
await sizeInput.press('Enter');
await page.waitForTimeout(1500);
const skip = page.getByText('skip', { exact: true });
(await skip.count()) > 0 && (await skip.first().click());
console.log('badge', await page.locator('[data-testid=breakpoint-badge], .badge').first().textContent().catch(() => null));

await page.locator('[data-testid=left-toggle]').click();
await page.locator('[data-testid=bar-toggle]').click();
await page.waitForTimeout(2500);
const wide = (await page.locator('[data-testid=canvas-frame]').first().boundingBox())!;
console.log('frame with bars closed', wide);
assert.ok(wide.width > frameBox.width + 100, 'frame grows when the bars close');
await shot('4-full-size-bars-closed');
await page.locator('[data-testid=left-toggle]').click();
await page.locator('[data-testid=bar-toggle]').click();
await page.waitForTimeout(2500);
assert.ok(Math.abs((await page.locator('[data-testid=canvas-frame]').first().boundingBox())!.width - frameBox.width) < 2, 'frame shrinks back when the bars open');

await chooseDevice('Phone');
const phone = (await page.locator('[data-testid=canvas-frame]').first().boundingBox())!;
console.log('single phone', phone);
assert.equal(Math.round(phone.width), 390, 'phone is 390 wide at 100%');
await page.locator('[data-testid=device-button]').click();
await page.waitForTimeout(500);
await shot('5-device-menu-open');
await page.keyboard.press('Escape');
await shot('5b-single-phone');

const playBox = async (label: string) => {
  await page.locator('[data-testid=page-play]').click();
  await page.locator('[data-testid=play-view]').waitFor();
  await page.waitForTimeout(2500);
  const box = (await page.locator('[data-testid=play-frame]').boundingBox())!;
  const stage = (await page.locator('[data-testid=play-view] .stage').boundingBox())!;
  console.log(label, 'play frame', box, 'play stage', stage);
  return { box, stage };
};
const playPhone = await playBox('phone');
assert.equal(Math.round(playPhone.box.width), Math.round(phone.width), 'phone width matches Play');
assert.equal(Math.round(playPhone.box.x - playPhone.stage.x), Math.round((playPhone.stage.width - 390) / 2), 'Play centres the phone');
assert.equal(Math.round(phone.x - shell.x), Math.round((shell.width - 390) / 2), 'Single centres the phone the same way');
await page.locator('[data-testid=play-bar] [data-testid=device-button]').click();
await shot('7-play-phone-device-menu');
await page.keyboard.press('Escape');
await page.locator('[data-testid=play-exit]').click();
await page.waitForTimeout(800);

await chooseDevice('Desktop');
await scrollOver(250);
await card.locator('h1').first().click();
await page.waitForTimeout(800);
await shot('6-single-desktop-scrolled-selected');

await chooseDevice('Full');
const again = (await page.locator('[data-testid=canvas-frame]').first().boundingBox())!;
assert.ok(Math.abs(again.width - frameBox.width) < 2, 'back to full size in one pick');
await shot('8-single-full-again');
const playFull = await playBox('full');
console.log('full: single', again, 'play', playFull.box);
assert.equal(Math.round(playFull.box.width), 1700, 'Play full fills the window');
assert.equal(Math.round(again.width), Math.round(shell.width), 'Single full fills its stage');
await shot('9-play-full');
await panel.close();
process.exit(0);
