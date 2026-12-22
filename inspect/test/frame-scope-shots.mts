import { insideFrame } from '../../npx/test/aim.mjs';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const OUT = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 6000;
const WRITE_MS = 2500;
const KEYS = ['/::desktop', '/::tablet', '/::phone'];
const root = mkdtempSync(join(tmpdir(), 'frame-scope-'));
mkdirSync(OUT, { recursive: true });
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const { page } = await openPanel(root, DARK);
await page.setViewportSize({ width: 2600, height: 1100 });
const frameOf = (key: string) => page.locator(`[data-testid=canvas-frame][data-key="${key}"]`);
const still = (name: string) => page.screenshot({ path: join(OUT, `${name}.png`) });
const source = () => readFileSync(join(root, 'src/routes/+page.svelte'), 'utf8');
const badge = () => page.locator('[data-testid=breakpoint-badge]').innerText();
const live = async (key: string) => {
  const box = (await frameOf(key).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 20, { steps: 4 });
  await frameOf(key).locator('iframe[data-ready=true]').waitFor({ state: 'attached', timeout: 30_000 }).catch(() => undefined);
  await page.waitForTimeout(2500);
};
const paddingIn = (key: string) => insideFrame(page, frameOf(key).locator('iframe').first()).locator('#title').evaluate((el) => getComputedStyle(el).paddingLeft);
const paddings = async () => {
  const out: Record<string, string> = {};
  for (const key of KEYS) {
    await live(key);
    out[key] = `${await paddingIn(key)}@${await insideFrame(page, frameOf(key).locator('iframe').first()).locator('body').evaluate(() => innerWidth)}`;
  }
  return out;
};

await page.locator('[data-testid=layers-tab]').click();
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(SETTLE_MS);
const desktop = (await frameOf('/::desktop').boundingBox())!;
await page.mouse.click(desktop.x + desktop.width / 2, desktop.y + desktop.height / 2);
await page.locator('[data-testid=frame-edit]').click();
await frameOf('/::tablet').waitFor({ timeout: 60_000 });
await page.mouse.move(0, 0);
await page.waitForTimeout(SETTLE_MS);
await page.locator('[data-testid=pages-canvas] iframe[data-ready=true]').first().waitFor({ timeout: 120_000 });

await page.mouse.move(1500, 700);
await page.keyboard.down('Control');
await page.mouse.wheel(0, 150);
await page.keyboard.up('Control');
await page.waitForTimeout(1500);

const selectTitle = async (key: string) => {
  await live(key);
  const box = (await insideFrame(page, frameOf(key).locator('iframe').first()).locator('#title').boundingBox())!;
  await page.mouse.click(box.x + 6, box.y + box.height / 2);
  await page.waitForTimeout(1500);
};
const setPadding = async (value: string) => {
  const field = page.locator('[data-row="padding"] input').first();
  await field.waitFor({ timeout: 5000 });
  await field.fill(value);
  await field.press('Enter');
  await page.waitForTimeout(WRITE_MS);
};

const step = async (key: string, name: string, value: string) => {
  name === 'xl' || (await selectTitle(key));
  console.log(`${name} badge:`, await badge());
  await still(`${name}-selected-bar`);
  await setPadding(value);
  console.log(`${name} source:`, source().split('<style>')[1].match(/(@media[^{]*\{\s*\.title\s*\{[^}]*\}|\.title\s*\{[^}]*\})/g));
  console.log(`${name} computed`, await paddings());
  await still(`${name}-frames`);
};

console.log('before', await paddings());
await step('/::desktop', 'desktop', '24');
await step('/::tablet', 'tablet', '40');
await step('/::phone', 'phone', '8');

await selectTitle('/::desktop');
await page.locator('[data-field=breakpoint]').click();
await page.locator('[data-breakpoint-item="2xl"]').click();
await page.waitForTimeout(500);
await step('/::desktop', 'xl', '60');
const siteUrl = await frameOf('/::desktop').locator('iframe').first().getAttribute('src');
const fresh = await (page.context().browser()!).newPage();
for (const width of [390, 768, 1440, 1600]) {
  await fresh.setViewportSize({ width, height: 900 });
  await fresh.goto(siteUrl!);
  await fresh.locator('#title').waitFor();
  console.log('served css at', width, await fresh.locator('#title').evaluate((el) => getComputedStyle(el).paddingLeft));
}
process.exit(0);
