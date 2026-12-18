import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const OUT = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 6000;
const root = mkdtempSync(join(tmpdir(), 'page-view-'));
const clips = mkdtempSync(join(tmpdir(), 'page-view-clip-'));
mkdirSync(OUT, { recursive: true });
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const { page } = await openPanel(root, DARK);
await page.setViewportSize({ width: 1700, height: 1000 });
const KEYS = ['/::desktop', '/::tablet', '/::phone'];
const frameOf = (key: string) => page.locator(`[data-testid=canvas-frame][data-key="${key}"]`);
let shot = 0;
const frames = () => page.screenshot({ path: join(clips, `${String(shot++).padStart(4, '0')}.png`) });
const still = (name: string) => page.screenshot({ path: join(OUT, `${name}.png`) });
const hold = async (ms: number) => {
  for (let i = 0; i < ms / 100; i++) {
    await frames();
    await page.waitForTimeout(100);
  }
};

await page.locator('[data-testid=pages-tab]').click();
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(SETTLE_MS);
await still('01-flows');
await hold(1500);

const desktop = (await frameOf('/::desktop').boundingBox())!;
await page.mouse.click(desktop.x + desktop.width / 2, desktop.y + desktop.height / 2);
await page.locator('[data-testid=frame-edit]').click();
await page.locator('[data-testid=page-back]').waitFor({ timeout: 30_000 });
await page.waitForTimeout(SETTLE_MS);
for (const key of KEYS) {
  assert.equal(await frameOf(key).count(), 1, `${key} is on the canvas`);
}
const live = await page.locator('[data-testid=pages-canvas] iframe[data-ready=true]').count();
assert.ok(live <= 2, `only the focused and hovered frames are live, found ${live}`);
await still('02-page-three-devices');
await hold(2000);

const phone = (await frameOf('/::phone').boundingBox())!;
await page.mouse.move(phone.x + phone.width / 2, phone.y + 40);
await hold(3500);
await still('03-hover-phone-live');

await page.keyboard.press('KeyP');
await page.locator('[data-testid=play-view]').waitFor();
await page.waitForTimeout(3000);
await still('04-play');
assert.ok(await page.locator('[data-testid=play-bar]').isVisible(), 'Play has its own bar');
assert.equal(await page.locator('[data-testid=play-bar] [data-testid=device-button]').count(), 1, 'the device menu is in the Play bar');
await page.locator('[data-testid=play-full]').click();
await page.waitForTimeout(1000);
assert.equal(await page.locator('[data-testid=play-bar]').count(), 0, 'full screen has no bar');
const fill = (await page.locator('[data-testid=play-frame]').boundingBox())!;
assert.deepEqual([fill.x, fill.y], [0, 0], 'full screen frame touches the window corner');
await page.locator('[data-testid=play-full-exit]').click();
await hold(2500);
await page.keyboard.press('Escape');
await page.locator('[data-testid=play-view]').waitFor({ state: 'detached' });
assert.ok(await page.locator('[data-testid=page-back]').isVisible(), 'Esc leaves Play and stays on the page');
await hold(1500);

await page.locator('[data-testid=page-play]').click();
await page.locator('[data-testid=play-view]').waitFor();
await page.locator('[data-testid=play-exit]').click();
await page.locator('[data-testid=play-view]').waitFor({ state: 'detached' });

await page.locator('[data-testid=page-back]').click();
await page.locator('[data-testid=page-back]').waitFor({ state: 'detached' });
await hold(1500);
await still('05-back-to-flows');

const mp4 = join(OUT, 'page-view.mp4');
const made = spawnSync('ffmpeg', ['-y', '-framerate', '10', '-i', join(clips, '%04d.png'), '-vf', 'scale=1700:-2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', mp4]);
assert.equal(made.status, 0, String(made.stderr));
console.log('done', OUT);
process.exit(0);
