import { insideFrame } from '../../npx/test/aim.mjs';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const OUT = process.env.SHOTS_DIR ?? join(tmpdir(), 'xl-frame-scope');
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 6000;
const WRITE_MS = 3500;
const KEYS = ['/::desktop', '/::xl', '/::tablet', '/::phone'];
const PADDING = '37';
const root = mkdtempSync(join(tmpdir(), 'xl-frame-'));
mkdirSync(OUT, { recursive: true });
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const { page } = await openPanel(root, DARK);
await page.setViewportSize({ width: 3200, height: 1200 });
const frameOf = (key: string) => page.locator(`[data-testid=canvas-frame][data-key="${key}"]`);
const inside = (key: string) => insideFrame(page, frameOf(key).locator('iframe').first());
const source = () => readFileSync(join(root, 'src/routes/+page.svelte'), 'utf8');
const live = async (key: string) => {
  const box = (await frameOf(key).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 20, { steps: 4 });
  await frameOf(key).locator('iframe[data-ready=true]').waitFor({ state: 'attached', timeout: 30_000 }).catch(() => undefined);
  await page.waitForTimeout(2500);
};
const paddings = async () => {
  const out: Record<string, string> = {};
  for (const key of KEYS) {
    await live(key);
    out[key] = await inside(key).locator('#title').evaluate((el) => getComputedStyle(el).padding);
  }

  return out;
};
const selectTitle = async (key: string) => {
  await live(key);
  const box = (await inside(key).locator('#title').boundingBox())!;
  await page.mouse.click(box.x + 6, box.y + box.height / 2);
  await page.waitForTimeout(1500);
};

await page.locator('[data-testid=layers-tab]').click();
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(SETTLE_MS);
const desktop = (await frameOf('/::desktop').boundingBox())!;
await page.mouse.click(desktop.x + desktop.width / 2, desktop.y + desktop.height / 2);
await page.locator('[data-testid=frame-edit]').click();
await frameOf('/::xl').waitFor({ timeout: 60_000 });
await page.mouse.move(0, 0);
await page.waitForTimeout(SETTLE_MS);
await page.locator('[data-testid=pages-canvas] iframe[data-ready=true]').first().waitFor({ timeout: 120_000 });
await page.mouse.move(1500, 700);
await page.keyboard.down('Control');
await page.mouse.wheel(0, 300);
await page.keyboard.up('Control');
await page.waitForTimeout(1500);

const before = await paddings();
console.log('before', before);
const sourceBefore = source();
await selectTitle(process.env.EDIT_KEY ?? '/::xl');
const field = page.locator('[data-row="padding"] input').first();
await field.waitFor({ timeout: 5000 });
await field.fill(PADDING);
await field.press('Enter');
await page.waitForTimeout(WRITE_MS + 2000);
await page.waitForTimeout(8000);
const after = await paddings();
console.log('inline', await Promise.all(KEYS.map(async (key) => [key, await inside(key).locator('#title').evaluate((el) => `${el.getAttribute('style')}|${innerWidth}`)])));
console.log('after', after);
const settled: Record<string, string> = {};
for (const key of KEYS) {
  settled[key] = await inside(key).locator('#title').evaluate((el) => {
    document.querySelectorAll('style[id="feega-preview"]').forEach((style) => style.remove());

    return getComputedStyle(el).padding;
  });
}
console.log('without the live preview', settled);
console.log('badge', await page.locator('[data-testid=scope-badge], .badge').allInnerTexts());
console.log('source media', source().split('<style>')[1]?.match(/@media[^{]*\{[\s\S]*?\}\s*\}/g));
console.log('source changed', source() !== sourceBefore);
const unchanged = ['/::desktop', '/::tablet', '/::phone'].every((key) => settled[key] === before[key]);
console.log('xl changed', settled['/::xl'] !== before['/::xl'], 'others unchanged', unchanged);
await page.screenshot({ path: join(OUT, 'xl-after-padding.png') });
process.exit(0);
