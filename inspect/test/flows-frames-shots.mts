import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const OUT = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 4000;
const PERSIST_WAIT_MS = 1200;
const root = mkdtempSync(join(tmpdir(), 'flows-frames-'));
const clips = mkdtempSync(join(tmpdir(), 'flows-frames-clip-'));
mkdirSync(OUT, { recursive: true });
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const { page } = await openPanel(root, DARK);
await page.setViewportSize({ width: 1700, height: 1000 });
const KEY = '/about::desktop';
const frameOf = (key: string) => page.locator(`[data-testid=canvas-frame][data-key="${key}"]`);
const slotOf = (key: string) => page.locator(`[data-testid=frame-slot][data-key="${key}"]`);
const boxOf = async (key: string) => (await frameOf(key).boundingBox())!;
const worldBox = (key: string) => frameOf(key).evaluate((el) => ({ x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: parseFloat(el.style.width), h: parseFloat(el.style.height) }));
const layoutFile = () => JSON.parse(readFileSync(join(root, '.feega/flows/layout.json'), 'utf8'));
let shot = 0;
const frames = async () => page.screenshot({ path: join(clips, `${String(shot++).padStart(4, '0')}.png`) });
const still = (name: string) => page.screenshot({ path: join(OUT, `${name}.png`) });
const dragBy = async (from: { x: number; y: number }, dx: number, dy: number, steps = 24) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(from.x + (dx * i) / steps, from.y + (dy * i) / steps);
    await frames();
  }
  await page.mouse.up();
};
const centre = (b: { x: number; y: number; width: number; height: number }) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

await page.locator('[data-testid=pages-tab]').click();
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(SETTLE_MS);
await still('01-flows-before');

const start = await boxOf(KEY);
await page.mouse.click(centre(start).x, centre(start).y);
await page.locator('[data-testid=frame-edit]').waitFor();
assert.ok(await page.locator('[data-testid=frame-outline]').isVisible(), 'a click selects with an outline');
assert.ok(await page.locator('[data-testid=pages-canvas]').isVisible(), 'a click does not open the editor');
await still('02-selected-edit-button');

const before = await worldBox(KEY);
const grab = centre(await boxOf(KEY));
await dragBy(grab, 180, 120);
const moved = await worldBox(KEY);
assert.ok(moved.x > before.x + 20 && moved.y > before.y + 20, `moved ${JSON.stringify(before)} -> ${JSON.stringify(moved)}`);
await still('03-moved');

const se = await page.locator(`[data-testid=frame-slot][data-key="${KEY}"] [data-handle=se]`).boundingBox();
const seAt = centre(se!);
await page.mouse.move(seAt.x, seAt.y);
await page.mouse.down();
for (let i = 1; i <= 20; i++) {
  await page.mouse.move(seAt.x + i * 6, seAt.y + i * 4);
  await frames();
}
assert.match(await page.locator('[data-testid=frame-dims]').innerText(), /^\d+ × \d+$/, 'the W × H label shows while dragging');
await still('04-resizing-label');
await page.mouse.up();
const grown = await worldBox(KEY);
assert.ok(grown.w > moved.w && grown.h > moved.h, 'the corner resize changed both sides');

const east = centre((await page.locator(`[data-testid=frame-slot][data-key="${KEY}"] [data-handle=e]`).boundingBox())!);
await dragBy(east, -160, 0, 16);
const narrower = await worldBox(KEY);
assert.ok(narrower.w < grown.w && narrower.h === grown.h, 'a side resize changes one dimension');
const iframeW = await frameOf(KEY).locator('iframe').evaluate((el) => parseFloat(el.style.width)).catch(() => null);
console.log('iframe width after resize', iframeW, 'frame', narrower.w);
await still('05-resized');

await page.waitForTimeout(PERSIST_WAIT_MS);
assert.deepEqual(layoutFile().boxes[KEY], { x: narrower.x, y: narrower.y, w: narrower.w, h: narrower.h }, 'the layout file holds the frame');

await page.reload();
await page.waitForTimeout(SETTLE_MS);
if ((await page.locator('[data-testid=pages-canvas]').count()) === 0) {
  await page.locator('[data-testid=flows-mode]').click();
}
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(SETTLE_MS);
const reloaded = await worldBox(KEY);
assert.deepEqual(reloaded, narrower, 'the position and size survive a reload');
await still('06-after-reload');

const again = centre(await boxOf(KEY));
await page.mouse.click(again.x, again.y);
await page.locator(`[data-testid=frame-slot][data-key="${KEY}"] [data-testid=frame-device][data-size=tablet]`).click();
await frameOf('/about::tablet').waitFor();
const tablet = await worldBox('/about::tablet');
assert.deepEqual([tablet.w, tablet.h], [768, 1024], 'the tablet frame has the preset size');
assert.ok(tablet.x >= reloaded.x + reloaded.w, 'the new frame sits beside the source');
await slotOf('/about::tablet').locator('[data-testid=frame-device][data-size=phone]').click();
assert.deepEqual([(await worldBox('/about::tablet')).w, (await worldBox('/about::tablet')).h], [390, 844], 'a frame snaps to a preset from its own buttons');
await slotOf('/about::tablet').locator('[data-testid=frame-device][data-size=desktop]').click();
assert.equal((await worldBox('/about::tablet')).w, 1440, 'a phone frame can become desktop again');
await still('07-device-frames');
await slotOf(KEY).locator('[data-testid=frame-device][data-size=tablet]').click();
assert.equal(await frameOf('/about::tablet').count(), 1, 'a device with a frame selects it instead of a duplicate');

await page.keyboard.press('Delete');
await page.waitForTimeout(400);
assert.equal(await frameOf('/about::tablet').count(), 0, 'Delete removes the selected frame');

const selectAgain = centre(await boxOf(KEY));
await page.mouse.click(selectAgain.x, selectAgain.y);
await page.locator('[data-testid=frame-outline]').waitFor();
await page.keyboard.press('Escape');
assert.equal(await page.locator('[data-testid=frame-outline]').count(), 0, 'Escape deselects');
await page.locator('[data-testid=pages-canvas]').waitFor();

const spot = centre(await boxOf(KEY));
await page.mouse.click(spot.x, spot.y);
await page.mouse.click(1650, 950);
assert.equal(await page.locator('[data-testid=frame-outline]').count(), 0, 'a click on empty canvas deselects');

await page.mouse.click(spot.x, spot.y);
await page.locator('[data-testid=frame-edit]').click();
await page.locator('[data-testid=app-frame]').waitFor();
assert.ok(await page.locator('[data-testid=app-frame]').isVisible(), 'Edit opens the editor');

await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(1500);
const target = centre(await boxOf(KEY));
await page.mouse.dblclick(target.x, target.y);
await page.locator('[data-testid=app-frame]').waitFor();
assert.ok(await page.locator('[data-testid=app-frame]').isVisible(), 'a double-click opens the editor');

await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(1500);
await page.locator('[data-testid=canvas-reset-layout]').click();
await page.waitForTimeout(PERSIST_WAIT_MS);
assert.deepEqual(layoutFile().boxes, {}, 'Reset layout clears the saved positions');
await still('08-reset');

const mp4 = join(OUT, 'drag-and-resize.mp4');
const made = spawnSync('ffmpeg', ['-y', '-framerate', '30', '-i', join(clips, '%04d.png'), '-vf', 'scale=1700:-2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', mp4]);
assert.equal(made.status, 0, String(made.stderr));
console.log('ok', OUT);
process.exit(0);
