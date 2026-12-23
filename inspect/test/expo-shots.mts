import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const APP = process.env.INSPECT_APP_ROOT!;
const SHOTS = process.env.SHOTS ?? join(process.cwd(), 'shots');
const ROUTE = process.env.ROUTE ?? '/';
const FILE = process.env.EDIT_FILE!;
const TITLE = process.env.TITLE!;
const AFTER = process.env.AFTER!;
const SIZE = process.env.SIZE ?? 'phone';
const LOAD_MS = Number(process.env.LOAD_MS ?? 25_000);
const SETTLE_MS = 5000;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(APP);
const { page } = panel;
await page.setViewportSize({ width: 1800, height: 1000 });
const wait = (ms: number) => page.waitForTimeout(ms);
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
await wait(LOAD_MS);
await shot('01-opened');

console.log('routes', JSON.stringify((await page.locator('[data-testid=pages-section]').innerText()).split('\n').filter(Boolean)));

if (ROUTE !== '/') {
  await page.locator('[data-testid=pages-section]').getByText(ROUTE.slice(1), { exact: true }).first().click();
  await wait(LOAD_MS / 2);
  await shot('01b-page-opened');
}

await page.mouse.move(900, 500);
await page.mouse.wheel(-Number(process.env.PAN ?? 360), 0);
await wait(800);

const canvasFrame = page.locator(`[data-testid=canvas-frame][data-key="${ROUTE}::${SIZE}"]`).first();
const frame = canvasFrame.locator('iframe').first().contentFrame();
const box0 = (await canvasFrame.boundingBox())!;
await page.mouse.move(box0.x + box0.width / 2, box0.y + 20, { steps: 4 });
await canvasFrame.locator('iframe[data-ready=true]').waitFor({ state: 'attached', timeout: 30_000 }).catch(() => undefined);
await wait(2500);

const target = frame.getByText(TITLE, { exact: true }).first();
await target.scrollIntoViewIfNeeded();
const box = (await target.boundingBox())!;
const frameBox = (await canvasFrame.boundingBox())!;
await page.mouse.click(box.x + 6, box.y + 6);
await wait(1500);
await shot('02-selected');

await page.mouse.dblclick(box.x + 6, box.y + 6);
await wait(800);
await page.keyboard.press('ControlOrMeta+a');
await page.keyboard.type(AFTER);
await page.keyboard.press('Escape');
await wait(300);
await page.mouse.click(frameBox.x + 4, frameBox.y + frameBox.height - 4);
await wait(SETTLE_MS);
await shot('03-edited');

const file = join(APP, FILE);
const edited = readFileSync(file, 'utf8');
console.log('file has new text', edited.includes(AFTER));
console.log('page has new text', (await frame.getByText(AFTER, { exact: true }).count()) > 0);
assert.ok(edited.includes(AFTER), 'the file holds the new text');

await page.keyboard.press('Meta+z');
await wait(SETTLE_MS);
await shot('04-undone');
const undone = readFileSync(file, 'utf8');
console.log('file has new text after undo', undone.includes(AFTER));
console.log('page has old text after undo', (await frame.getByText(TITLE, { exact: true }).count()) > 0);
assert.ok(!undone.includes(AFTER), 'undo restores the file');

await panel.close();
