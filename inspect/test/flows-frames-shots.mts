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

await page.locator('[data-testid=layers-tab]').click();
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

await frameOf(KEY).locator('iframe[data-ready=true]').waitFor({ timeout: 60_000 });
await page.evaluate((key) => {
  const w = window as unknown as { __loads: number; __keys: string[] };
  w.__loads = 0;
  w.__keys = [];
  document.addEventListener('load', (e) => e.target instanceof HTMLIFrameElement && e.target.closest('[data-testid=canvas-frame]') && ((w.__loads += 1), w.__keys.push(e.target.closest('[data-key]')!.getAttribute('data-key')!)), true);
  (document.querySelector(`[data-key="${key}"] iframe`) as HTMLElement & { __mark?: boolean }).__mark = true;
}, KEY);
const loadsNow = () => page.evaluate(() => (window as unknown as { __loads: number }).__loads);
const loadKeys = () => page.evaluate(() => (window as unknown as { __keys: string[] }).__keys);
const sameIframe = (key: string) => page.evaluate((k) => (document.querySelector(`[data-key="${k}"] iframe`) as (HTMLElement & { __mark?: boolean }) | null)?.__mark === true, key);
const headGap = async () => {
  const head = (await page.locator('[data-testid=canvas-row]').filter({ hasText: '/about' }).first().boundingBox())!;
  const frame = await boxOf(KEY);

  return { dx: Math.round(head.x - frame.x), dy: Math.round(frame.y - (head.y + head.height)) };
};
const offFlush = () =>
  page.evaluate(() => {
    const frames = [...document.querySelectorAll<HTMLElement>('[data-testid=canvas-frame]')];
    const bad: string[] = [];
    for (const frame of frames) {
      const label = frame.querySelector('.frame-label');
      if (label && Math.abs(label.getBoundingClientRect().left - frame.getBoundingClientRect().left) > 1) {
        bad.push(`frame-label ${frame.dataset.key}`);
      }
    }
    for (const row of document.querySelectorAll<HTMLElement>('[data-testid=canvas-row]')) {
      const name = row.querySelector('.name, [data-testid=example-picker]') ?? row;
      const range = document.createRange();
      range.selectNodeContents(name);
      const text = range.getBoundingClientRect().left;
      const frame = frames.filter((f) => f.dataset.key?.endsWith('::desktop')).sort((a, b) => Math.abs(a.getBoundingClientRect().left - text) - Math.abs(b.getBoundingClientRect().left - text))[0];
      if (frame && Math.abs(text - frame.getBoundingClientRect().left) > 1) {
        bad.push(`row ${name.textContent?.trim()} ${Math.round(text - frame.getBoundingClientRect().left)}`);
      }
    }

    return bad;
  });
const headBefore = await headGap();
assert.deepEqual(await offFlush(), [], 'every label starts flush with its frame');
const snapSrc = () => frameOf(KEY).locator('img.shot').evaluate((el) => el.getAttribute('src')?.slice(-64) ?? null).catch(() => null);
const snapBefore = await snapSrc();
const before = await worldBox(KEY);
const grab = centre(await boxOf(KEY));
await dragBy(grab, 180, 120);
const moved = await worldBox(KEY);
assert.ok(moved.x > before.x + 20 && moved.y > before.y + 20, `moved ${JSON.stringify(before)} -> ${JSON.stringify(moved)}`);
assert.deepEqual(await headGap(), headBefore, 'the header moves with the frame');
assert.deepEqual(await offFlush(), [], 'labels stay flush after a drag');
await page.waitForTimeout(2500);
assert.equal(await snapSrc(), snapBefore, 'moving keeps the snapshot as it was');
console.log('loaded during drag', await loadKeys());
assert.equal(await loadsNow(), 0, 'dragging never reloads the page inside');
assert.ok(await sameIframe(KEY), 'dragging keeps the same iframe element');
await still('03-moved');

const se = await page.locator(`[data-testid=frame-slot][data-key="${KEY}"] [data-handle=se]`).boundingBox();
const seAt = centre(se!);
await page.mouse.move(seAt.x, seAt.y);
await page.mouse.down();
for (let i = 1; i <= 20; i++) {
  await page.mouse.move(seAt.x + i * 6, seAt.y + i * 4);
  await frames();
}
assert.deepEqual(await offFlush(), [], 'labels stay flush while resizing');
assert.match(await page.locator('[data-testid=frame-dims]').innerText(), /^\d+ × \d+$/, 'the W × H label shows while dragging');
await still('04-resizing-label');
await page.mouse.up();
const grown = await worldBox(KEY);
assert.ok(grown.w > moved.w && grown.h > moved.h, 'the corner resize changed both sides');
assert.equal(await loadsNow(), 0, 'resizing never reloads the page inside');
assert.ok(await sameIframe(KEY), 'resizing keeps the same iframe element');

const east = centre((await page.locator(`[data-testid=frame-slot][data-key="${KEY}"] [data-handle=e]`).boundingBox())!);
await dragBy(east, -160, 0, 16);
const narrower = await worldBox(KEY);
assert.ok(narrower.w < grown.w && narrower.h === grown.h, 'a side resize changes one dimension');
assert.equal(await loadsNow(), 0, 'a side resize never reloads the page inside');
assert.equal((await headGap()).dx, headBefore.dx, 'the header tracks the left edge');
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

const plusOf = (key: string) => slotOf(key).locator('[data-testid=frame-plus]');
const choose = async (key: string, id: string) => {
  await plusOf(key).click();
  await page.locator(`[data-testid=frame-menu-${id}]`).click();
};
const again = centre(await boxOf(KEY));
await page.mouse.click(again.x, again.y);
assert.equal(await page.locator('[data-testid=frame-device]').count(), 0, 'no device icons in any header');
await plusOf(KEY).waitFor();
await still('09-selected-plus');

const plusAt = centre((await plusOf(KEY).boundingBox())!);
const pullOf = async (key: string) => centre((await plusOf(key).boundingBox())!).x - plusAt.x;
await page.mouse.move(plusAt.x + 70, plusAt.y);
await page.waitForTimeout(500);
assert.ok(Math.abs(await pullOf(KEY)) < 0.05, 'far from the button there is no pull');
await page.mouse.move(plusAt.x + 36, plusAt.y, { steps: 8 });
await page.waitForTimeout(500);
const pulled = await pullOf(KEY);
assert.ok(pulled > 0.3 && pulled <= 6.5, `the button leans toward the pointer (${pulled})`);
await still('10-magnet-pull');
await page.mouse.move(plusAt.x + 400, plusAt.y + 300, { steps: 6 });
await page.waitForTimeout(600);
assert.ok(Math.abs(await pullOf(KEY)) < 0.05, 'the button springs back');

await plusOf(KEY).click();
await page.locator('[data-testid=frame-menu]').waitFor();
assert.equal(await page.locator('[data-testid=frame-menu-desktop]').count(), 1, 'a frame that is not desktop size offers Desktop view');
await still('11-plus-menu');
await page.locator('[data-testid=frame-menu-tablet]').click();
await frameOf('/about::tablet').waitFor();
const tablet = await worldBox('/about::tablet');
assert.deepEqual([tablet.w, tablet.h], [768, 1024], 'the tablet frame has the preset size');
assert.ok(tablet.x >= reloaded.x + reloaded.w || tablet.y >= reloaded.y + reloaded.h, 'the new frame sits beside the source');
const overlaps = async (frameKeyToCheck: string) => {
  const all = await page.evaluate(() => [...document.querySelectorAll('[data-testid=canvas-frame]')].map((f) => ({ k: f.getAttribute('data-key'), x: parseFloat((f as HTMLElement).style.left), y: parseFloat((f as HTMLElement).style.top), w: parseFloat((f as HTMLElement).style.width), h: parseFloat((f as HTMLElement).style.height) })));
  const mine = all.find((f) => f.k === frameKeyToCheck)!;

  return all.filter((o) => o.k !== mine.k && mine.x < o.x + o.w && o.x < mine.x + mine.w && mine.y < o.y + o.h && o.y < mine.y + mine.h).map((o) => o.k);
};
assert.deepEqual(await overlaps('/about::tablet'), [], 'a new device frame overlaps nothing');
await still('06b-new-tablet');
assert.deepEqual(await offFlush(), [], 'labels are flush on device frames too');
assert.equal(await page.locator('[data-testid=canvas-device]').count(), 0, 'no second set of device buttons in the page header');
await choose('/about::tablet', 'phone');
assert.deepEqual([(await worldBox('/about::tablet')).w, (await worldBox('/about::tablet')).h], [390, 844], 'a frame snaps to a preset from its menu');
await plusOf('/about::tablet').click();
await page.locator('[data-testid=frame-menu-desktop]').waitFor();
await page.locator('[data-testid=frame-menu-desktop]').click();
assert.equal((await worldBox('/about::tablet')).w, 1440, 'a phone frame can become desktop again');
await still('07-device-frames');
await frameOf(KEY).locator('[data-testid=canvas-open]').dispatchEvent('click');
await choose(KEY, 'tablet');
assert.equal(await frameOf('/about::tablet').count(), 1, 'a view that has a frame selects it instead of a duplicate');

await frameOf(KEY).locator('[data-testid=canvas-open]').dispatchEvent('click');
await choose(KEY, 'variant');
await frameOf('/about::copy-1').waitFor();
assert.deepEqual(await overlaps('/about::copy-1'), [], 'a new variant overlaps nothing');
assert.match(await slotOf('/about::copy-1').locator('[data-testid=frame-copy-tag]').innerText(), /variant 1/, 'the variant is labelled');
assert.deepEqual(await offFlush(), [], 'labels are flush with variants too');
await page.keyboard.press('0');
await page.waitForTimeout(900);
await still('12-variant');
await page.waitForTimeout(PERSIST_WAIT_MS);
assert.deepEqual(layoutFile().copies, ['/about::copy-1'], 'the variant is saved in the layout file');
await choose('/about::copy-1', 'delete');
assert.equal(await frameOf('/about::copy-1').count(), 0, 'Delete in the menu removes the variant');

await frameOf('/about::tablet').locator('[data-testid=canvas-open]').dispatchEvent('click');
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
