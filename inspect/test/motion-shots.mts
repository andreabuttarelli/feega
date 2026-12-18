import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const ROOT = process.env.INSPECT_APP_ROOT!;
const FRAMES = join(SHOTS, 'frames');
mkdirSync(FRAMES, { recursive: true });

const MOTION_CSS = join(ROOT, 'src/motion.css');
const APP_JSX = join(ROOT, 'src/App.jsx');
const read = (path: string) => readFileSync(path, 'utf8');

const panel = await openPanel(ROOT);
const { page, frame } = panel;
let frameNo = 0;

const snap = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const shot = async (name: string) => {
  await page.locator('[data-testid=animations]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const record = async () => page.screenshot({ path: join(FRAMES, `f${String(frameNo++).padStart(4, '0')}.png`) });
const settle = (ms = 700) => page.waitForTimeout(ms);

assert.equal(await page.locator('[data-testid=motion-toggle]').count(), 0);
assert.equal(await page.locator('[data-testid=motion-tab]').count(), 0);
await panel.pickAt('.badge');
await page.locator('[data-testid=animations]').waitFor();
await page.locator('[data-testid=animation-row]', { hasText: 'pop' }).waitFor();
assert.equal(await page.locator('[data-testid=motion-panel]').count(), 0);
await shot('01-style-animations-section');
await page.locator('[data-testid=edit-in-timeline]').click();
await page.locator('[data-testid=motion-panel]').waitFor();
await settle(1000);
assert.equal(await page.locator('[data-testid=motion-track]').count(), 1);
await shot('02-timeline-opened-from-style');

await page.locator('[data-testid=motion-replay]').click();
await page.waitForTimeout(2500);
await page.locator('[data-testid=motion-track]').first().waitFor();
assert.equal(await page.locator('[data-testid=motion-time]').innerText(), '0.00s');
await snap('02b-replay-entrance-paused-at-0');

const ruler = page.locator('[data-testid=motion-ruler]');
const box = (await ruler.boundingBox())!;
const y = box.y + box.height / 2;
await page.mouse.move(box.x + 2, y);
await page.mouse.down();
await record();
for (let i = 1; i <= 24; i++) {
  await page.mouse.move(box.x + 2 + ((box.width - 4) * i) / 24 / 2.2, y);
  await page.waitForTimeout(60);
  await record();
}
await snap('03-scrubbed');
await page.mouse.up();
console.log('time after scrub', await page.locator('[data-testid=motion-time]').innerText());

const badge = page.locator('[data-testid=motion-track]', { hasText: 'pop' });
await badge.locator('button.label').click();
await page.locator('[data-testid=motion-title]').waitFor();
await shot('04-compact-section-selected');

const before = read(MOTION_CSS);
await page.locator('[data-testid=keyframes-button]').click();
await page.locator('[data-testid=keyframes-popover]').waitFor();
const opacity = page.locator('[data-testid=motion-value][data-prop=opacity]').first();
await opacity.fill('0.25');
await opacity.press('Enter');
await opacity.blur();
await settle(1500);
const afterKeyframe = read(MOTION_CSS);
assert.notEqual(afterKeyframe, before);
assert.match(afterKeyframe, /from \{\s*opacity: 0\.25;/);
await snap('05-keyframe-value-edited');
await page.keyboard.press('Escape');
await settle(300);
await record();

const stop = badge.locator('[data-testid=motion-stop]').last();
const stopBox = (await stop.boundingBox())!;
await page.mouse.move(stopBox.x + stopBox.width / 2, stopBox.y + stopBox.height / 2);
await page.mouse.down();
await page.mouse.move(stopBox.x - 60, stopBox.y + stopBox.height / 2, { steps: 8 });
await snap('06-dragging-keyframe');
await page.mouse.up();
await settle(1500);
const afterMove = read(MOTION_CSS);
assert.match(afterMove, /\d\d% \{/);
await snap('07-keyframe-moved');

const grip = page.locator('[data-testid=motion-track]', { hasText: 'pop' }).locator('[data-testid=motion-resize]');
const gripBox = (await grip.boundingBox())!;
await page.mouse.move(gripBox.x + 3, gripBox.y + 6);
await page.mouse.down();
await page.mouse.move(gripBox.x + 3 + 90, gripBox.y + 6, { steps: 8 });
await page.mouse.up();
await settle(1500);
const afterDuration = read(MOTION_CSS);
assert.notEqual(afterDuration, afterMove);
assert.doesNotMatch(afterDuration, /animation: pop 800ms/);
await snap('08-duration-resized');

await panel.pickAt('.btn');
await page.locator('[data-testid=animation-row]', { hasText: 'background-color' }).waitFor();
await page.locator('[data-testid=edit-in-timeline]').click();
await settle(800);
const transition = page.locator('[data-testid=motion-track]', { hasText: 'background-color' });
await transition.locator('button.label').click();
await snap('09-transition-track');
const duration = page.locator('[data-testid=motion-duration]');
await duration.fill('500');
await duration.press('Enter');
await duration.blur();
await settle(1500);
assert.match(read(MOTION_CSS), /transition: background-color 500ms ease/);
await snap('10-transition-duration-edited');

await panel.pickAt('.animate-pulse');
await page.locator('[data-testid=animation-row]', { hasText: 'pulse' }).waitFor();
await page.locator('[data-testid=edit-in-timeline]').click();
await settle(500);
const pulse = page.locator('[data-testid=motion-track]', { hasText: 'pulse' });
await pulse.locator('button.label').click();
const pulseDuration = page.locator('[data-testid=motion-duration]');
await pulseDuration.fill('1350');
await pulseDuration.press('Enter');
await pulseDuration.blur();
await settle(1800);
assert.match(read(APP_JSX), /animate-\[pulse_1350ms_/);
await snap('11-tailwind-animate-edited');

const tailwindLink = page.locator('[data-testid=motion-track]', { hasText: 'App.jsx' });
console.log('tailwind rows', await tailwindLink.count());


await panel.pickAt('.badge');
await page.locator('[data-testid=animation-row]', { hasText: 'pop' }).waitFor();
await page.locator('[data-testid=edit-in-timeline]').click();
await settle(800);
const badgeRow = page.locator('[data-testid=motion-track]', { hasText: 'pop' });
await badgeRow.locator('button.label').click();
await badgeRow.locator('[data-testid=motion-stop]').first().click();
await shot('12a-compact-section');
assert.equal(await page.locator('[data-testid=easing-editor]').count(), 0);
await page.locator('[data-testid=segment-chip]').click();
const segment = page.locator('[data-testid=segment-chip-popover] [data-testid=easing-editor]');
await segment.waitFor();
await snap('13-curve-popover-open');

await segment.locator('[data-preset=expo-in-out]').click();
await settle(1500);
assert.match(read(MOTION_CSS), /animation-timing-function: cubic-bezier\(0\.87, 0, 0\.13, 1\)/);
await snap('14-preset-applied');
await record();

const handle = segment.locator('[data-testid=easing-handle-1]');
const handleBox = (await handle.boundingBox())!;
await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
await page.mouse.down();
await page.mouse.move(handleBox.x + 40, handleBox.y - 50, { steps: 10 });
const previewText = await segment.locator('[data-testid=easing-text]').innerText();
const liveEasing = await page.frames()[1].evaluate(() => document.getAnimations().find((a) => (a as CSSAnimation).animationName === 'pop')!.effect!.getKeyframes()[0].easing);
assert.equal(liveEasing, previewText);
await snap('15-custom-curve-dragging');
await page.mouse.up();
await settle(1500);
const afterDrag = read(MOTION_CSS);
assert.match(afterDrag, /animation-timing-function: cubic-bezier\(/);
assert.doesNotMatch(afterDrag, /cubic-bezier\(0\.87, 0, 0\.13, 1\)/);
await snap('16-custom-curve-written');
await record();

await page.keyboard.press('Escape');
await settle(300);
assert.equal(await page.locator('[data-testid=segment-chip-popover]').count(), 0);

await page.locator('[data-testid=curve-chip]').click();
const whole = page.locator('[data-testid=curve-chip-popover] [data-testid=easing-editor]');
await whole.locator('[data-preset=back]').click();
await settle(1500);
assert.match(read(MOTION_CSS), /animation: pop \d+ms cubic-bezier\(0\.34, 1\.56, 0\.64, 1\)/);
await snap('17-whole-curve-back');
await page.keyboard.press('Escape');
await settle(300);

await page.locator('[data-testid=keyframes-button]').click();
await page.locator('[data-testid=keyframes-popover]').waitFor();
await snap('20-keyframe-popover-open');
await page.locator('[data-testid=stop-chip-0]').click();
await page.locator('[data-testid=stop-chip-0-popover]').waitFor();
assert.equal(await page.locator('[data-testid=keyframes-popover]').count(), 1);
await snap('21-two-level-popover');
await page.keyboard.press('Escape');
await settle(300);
assert.equal(await page.locator('[data-testid=stop-chip-0-popover]').count(), 0);
assert.equal(await page.locator('[data-testid=keyframes-popover]').count(), 1);
await page.keyboard.press('Escape');
await settle(300);
assert.equal(await page.locator('[data-testid=keyframes-popover]').count(), 0);

await page.locator('[data-testid=keyframes-button]').click();
await page.locator('[data-testid=stop-chip-0]').click();
await page.locator('[data-testid=stop-chip-0-popover]').waitFor();
await page.mouse.click(250, 900);
await settle(400);
assert.equal(await page.locator('[data-testid=stop-chip-0-popover]').count(), 0);
assert.equal(await page.locator('[data-testid=keyframes-popover]').count(), 0);

await page.locator('[data-testid=more-button]').click();
await page.locator('[data-testid=more-popover]').waitFor();
await snap('22-more-popover');
await page.keyboard.press('Escape');

const original = fileURLToPath(new URL('./fixtures/motion-app/src/motion.css', import.meta.url));
let diff = '';
try {
  execSync(`diff -u "${original}" "${MOTION_CSS}"`);
} catch (error) {
  diff = String((error as { stdout: Buffer }).stdout);
}
writeFileSync(join(SHOTS, 'easing-edits.diff'), diff);
assert.match(diff, /animation-timing-function/);

await panel.pickAt('[class*="animate-"]');
await page.locator('[data-testid=animation-row]', { hasText: 'pulse' }).waitFor();
await page.locator('[data-testid=edit-in-timeline]').click();
await settle(500);
await page.locator('[data-testid=motion-track]', { hasText: 'pulse' }).locator('button.label').click();
await page.locator('[data-testid=curve-chip]').click();
await page.locator('[data-testid=curve-chip-popover] [data-preset=expo-in-out]').click();
await settle(1800);
assert.match(read(APP_JSX), /animate-\[pulse_\d+ms_cubic-bezier\(0\.87,_0,_0\.13,_1\)_infinite\]/);
await snap('18-tailwind-curve');
await page.keyboard.press('Escape');
await settle(300);

await page.locator('[data-testid=close-timeline]').click();
assert.equal(await page.locator('[data-testid=motion-panel]').count(), 0);
await shot('19-timeline-closed-back-to-style');
await page.locator('[data-testid=element-changes-tab]').click();
await snap('12-changes');

await panel.close();
console.log('done');
