import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localPicturePath } from '../src/host/local-picture.ts';
import { chromium } from 'playwright';
import { openPanel } from './harness.mts';

const OUT = process.env.PICTURE_OUT ?? mkdtempSync(join(tmpdir(), 'feega-picture-out-'));
const PICTURE_WAIT_MS = 8 * 60_000;
const PICTURES_WANTED = 1;
const HEADING = 'Northwind picture check';

const home = mkdtempSync(join(tmpdir(), 'feega-home-'));
process.env.FEEGA_HOME = home;
process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

const app = mkdtempSync(join(tmpdir(), 'feega-picture-app-'));
cpSync(new URL('./fixtures/sveltekit-css/', import.meta.url), app, { recursive: true });
mkdirSync(OUT, { recursive: true });

const panel = await openPanel(app);
const { page } = panel;

await page.locator('[data-testid="layers-tab"]').click();
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid="pages-canvas"]').waitFor();

const pageFile = join(app, 'src/routes/+page.svelte');
const heading = /<h1[^>]*>([^<]*)<\/h1>/.exec(readFileSync(pageFile, 'utf8'));
assert.ok(heading, 'the fixture home page has a heading to change');
writeFileSync(pageFile, readFileSync(pageFile, 'utf8').replace(heading[0], heading[0].replace(heading[1], HEADING)));

const waitForPicture = async () => {
  const deadline = Date.now() + PICTURE_WAIT_MS;
  while (Date.now() < deadline) {
    if (panel.pictureOutcomes.length >= PICTURES_WANTED) {
      return;
    }
    await page.waitForTimeout(500);
  }
  throw new Error('the capture never fired');
};

await waitForPicture();

const saved = ['image/webp', 'image/jpeg'].map((mime) => localPicturePath(app, mime, home)).find((file) => existsSync(file));
assert.ok(saved, `a picture file exists under ${home}`);
assert.ok(readFileSync(saved).length <= 150 * 1024, 'the picture is under 150 KB');
cpSync(saved, join(OUT, `capture${saved.slice(saved.lastIndexOf('.'))}`));

const browser = await chromium.launch();
const reference = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await reference.goto(panel.url);
await reference.screenshot({ path: join(OUT, 'page.png') });
await browser.close();

console.log(`PICTURE ${join(OUT, readdirSync(OUT).find((name) => name.startsWith('capture'))!)} outcomes=${panel.pictureOutcomes.join(',')}`);

await panel.close();
