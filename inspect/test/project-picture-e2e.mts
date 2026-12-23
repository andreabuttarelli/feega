import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localPicturePath } from '../src/host/local-picture.ts';
import { openPanel } from './harness.mts';

const WATCH_MS = 45_000;
const BASELINE_MS = 4000;
const LONG_FRAME_MS = 50;
const EDIT_FRAME_BUDGET_MS = 600;
const HEADING = 'Northwind picture check';

type Frames = { worst: number; long: number };

const home = mkdtempSync(join(tmpdir(), 'feega-home-'));
process.env.FEEGA_HOME = home;
process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

const app = mkdtempSync(join(tmpdir(), 'feega-picture-app-'));
cpSync(new URL('./fixtures/sveltekit-css/', import.meta.url), app, { recursive: true });

const panel = await openPanel(app);
const { page } = panel;

await page.locator('[data-testid="layers-tab"]').click();
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid="pages-canvas"]').waitFor();

await page.evaluate(`(() => {
  window.__frames = { worst: 0, long: 0 };
  let last = performance.now();
  const tick = (now) => {
    const gap = now - last;
    last = now;
    window.__frames.worst = Math.max(window.__frames.worst, gap);
    window.__frames.long += gap > ${LONG_FRAME_MS} ? 1 : 0;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})()`);
await page.waitForTimeout(BASELINE_MS);
const framesOf = () => page.evaluate('window.__frames') as Promise<Frames>;
const idleFrames = await framesOf();
await page.evaluate('window.__frames = { worst: 0, long: 0 }');

const pageFile = join(app, 'src/routes/+page.svelte');
const heading = /<h1[^>]*>([^<]*)<\/h1>/.exec(readFileSync(pageFile, 'utf8'));
assert.ok(heading, 'the fixture home page has a heading to change');
writeFileSync(pageFile, readFileSync(pageFile, 'utf8').replace(heading[0], heading[0].replace(heading[1], HEADING)));

await page.waitForTimeout(WATCH_MS);

const watched = await framesOf();
console.log(`FRAMES (no cpu throttle): idle worst=${Math.round(idleFrames.worst)}ms long=${idleFrames.long}, after the edit worst=${Math.round(watched.worst)}ms long=${watched.long}`);
assert.ok(watched.worst <= EDIT_FRAME_BUDGET_MS, 'an edit never freezes the editor for long');
assert.deepEqual(panel.pictureOutcomes, [], 'outside the desktop app the editor never renders a page for a picture');
assert.ok(!['image/webp', 'image/jpeg'].some((mime) => existsSync(localPicturePath(app, mime, home))), 'no picture file was written');

console.log('PICTURE none, as the rules say outside the desktop app');

await panel.close();
