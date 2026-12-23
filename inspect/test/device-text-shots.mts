import { insideFrame } from '../../npx/test/aim.mjs';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const OUT = process.env.SHOTS_DIR!;
const FIXTURE = process.env.FIXTURE ?? 'sveltekit-css';
const SITE = fileURLToPath(new URL(`./fixtures/${FIXTURE}`, import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = Number(process.env.SETTLE_MS ?? 6000);
const WRITE_MS = 3500;
const SHORT_TEXT = 'Plan fast';
const KEYS = ['/::desktop', '/::tablet', '/::phone'];
const root = mkdtempSync(join(tmpdir(), 'device-text-'));
mkdirSync(OUT, { recursive: true });
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const { page } = await openPanel(root, DARK);
await page.setViewportSize({ width: 2600, height: 1100 });
const frameOf = (key: string) => page.locator(`[data-testid=canvas-frame][data-key="${key}"]`);
const inside = (key: string) => insideFrame(page, frameOf(key).locator('iframe').first());
const still = (name: string) => page.screenshot({ path: join(OUT, `${FIXTURE}-${name}.png`) });
const source = () => readFileSync(join(root, 'src/routes/+page.svelte'), 'utf8');
const live = async (key: string) => {
  const box = (await frameOf(key).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 20, { steps: 4 });
  await frameOf(key).locator('iframe[data-ready=true]').waitFor({ state: 'attached', timeout: 30_000 }).catch(() => undefined);
  await page.waitForTimeout(2500);
};
const texts = async () => {
  const out: Record<string, string> = {};
  for (const key of KEYS) {
    await live(key);
    out[key] = await inside(key).locator('#title').innerText();
  }
  return out;
};
const titleBox = async (key: string) => (await inside(key).locator('#title').boundingBox())!;
const selectTitle = async (key: string) => {
  await live(key);
  const box = await titleBox(key);
  await page.mouse.click(box.x + 6, box.y + box.height / 2);
  await page.waitForTimeout(1500);
};
const dots = () => page.locator('[data-override]').evaluateAll((els) => els.map((el) => `${el.closest('[data-row]')?.getAttribute('data-row')}: ${el.getAttribute('title')}`));
const hints = () => page.locator('[data-override-elsewhere]').evaluateAll((els) => els.map((el) => `${el.closest('[data-row]')?.getAttribute('data-row')}: ${el.getAttribute('title')}`));
const setField = async (row: string, value: string) => {
  const field = page.locator(`[data-row="${row}"] input`).first();
  await field.waitFor({ timeout: 5000 });
  await field.fill(value);
  await field.press('Enter');
  await page.waitForTimeout(WRITE_MS);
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

console.log('before', await texts());
await live('/::phone');
await selectTitle('/::phone');
const box = await titleBox('/::phone');
await page.mouse.dblclick(box.x + 20, box.y + box.height / 2);
await page.waitForTimeout(1500);
console.log('editable in phone:', await inside('/::phone').locator('[contenteditable]').count());
await page.keyboard.press('ControlOrMeta+A');
await page.keyboard.type(SHORT_TEXT);
await still('1-typing-in-phone');
await page.keyboard.press('Enter');
await page.waitForTimeout(WRITE_MS + 3000);
console.log('after phone edit', await texts());
console.log('source heading:', source().match(/<h1[^>]*>[\s\S]*?<\/h1>/)?.[0]);
console.log('source style:', source().split('<style>')[1]?.match(/@media[^{]*\{[\s\S]*?\}\s*\}|\.title-[a-z]+\s*\{[^}]*\}/g));
await still('2-after-phone-edit');

await selectTitle('/::phone');
await setField('padding', '8');
await setField('font-size', '22');
console.log('phone source style:', source().split('<style>')[1]?.match(/@media[^{]*\{[\s\S]*?\}\s*\}/g));
await selectTitle('/::phone');
console.log('phone dots:', await dots());
await still('3-phone-right-bar');

await selectTitle('/::desktop');
console.log('desktop hints:', await hints(), 'desktop dots:', await dots());
await still('4-desktop-right-bar');

await selectTitle('/::tablet');
console.log('tablet dots:', await dots(), 'hints:', await hints());

await selectTitle('/::phone');
const dot = page.locator('[data-row="padding"] [data-override]').first();
await dot.click();
await page.waitForTimeout(WRITE_MS);
console.log('after reset padding, phone dots:', await dots());
console.log('after reset padding, media:', source().split('<style>')[1]?.match(/@media[^{]*\{[\s\S]*?\}\s*\}/g) ?? source().match(/<h1[^>]*>/)?.[0]);
await still('5-after-reset-padding');

await page.locator('[data-row="text-variants"] [data-override]').click();
await page.waitForTimeout(WRITE_MS + 3000);
console.log('after text reset', await texts());
console.log('source heading:', source().match(/<h1[^>]*>[\s\S]*?<\/h1>/)?.[0]);
await still('6-after-text-reset');
process.exit(0);
