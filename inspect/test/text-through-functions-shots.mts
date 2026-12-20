import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const REPO = fileURLToPath(new URL('../..', import.meta.url));
const SETTLE_MS = 4000;
const LABEL_FILE = join(REPO, 'landing/src/lib/site/home/works-with.ts');
const GUIDE_FILE = join(REPO, 'landing/src/lib/site/home/EditorGuide.svelte');
const LABEL_BEFORE = 'works with';
const LABEL_AFTER = 'runs with';
const GUIDE_BEFORE = 'how scope and detach work';
const GUIDE_AFTER = 'how scope works';
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(join(REPO, 'landing'), DARK);
const { page } = panel;
await page.setViewportSize({ width: 2600, height: 1100 });
const KEY = '/::desktop';
const canvasFrame = page.locator(`[data-testid=canvas-frame][data-key="${KEY}"]`);
const frame = canvasFrame.locator('iframe').first().contentFrame();
const wait = (ms: number) => page.waitForTimeout(ms);
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const live = async () => {
  const box = (await canvasFrame.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 20, { steps: 4 });
  await canvasFrame.locator('iframe[data-ready=true]').waitFor({ state: 'attached', timeout: 30_000 }).catch(() => undefined);
  await wait(2500);
};
const text = (selector: string) => frame.locator(selector).first().innerText();

async function type(selector: string, value: string) {
  const target = frame.locator(selector).first();
  await target.scrollIntoViewIfNeeded();
  await wait(600);
  const box = (await target.boundingBox())!;
  const frameBox = (await canvasFrame.boundingBox())!;
  await page.mouse.click(box.x + 6, box.y + 6);
  await wait(500);
  await page.mouse.dblclick(box.x + 6, box.y + 6);
  await wait(800);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(value);
  await page.keyboard.press('Escape');
  await wait(300);
  await page.mouse.click(frameBox.x + 4, frameBox.y + frameBox.height - 4);
  await wait(SETTLE_MS);
}

await wait(SETTLE_MS);
await live();
await shot('01-landing-before');
assert.equal((await text('.works .label')).trim(), LABEL_BEFORE);

await type('.works .label', LABEL_AFTER);
await shot('02-lower-constant-edited');
assert.match(readFileSync(LABEL_FILE, 'utf8'), new RegExp(`WORKS_WITH_LABEL = '${LABEL_AFTER}'`), 'the constant behind lower() changed');
assert.equal((await text('.works .label')).trim(), LABEL_AFTER, 'the frame shows the new text');

await page.keyboard.press('Meta+z');
await wait(SETTLE_MS);
await shot('03-undo');
assert.match(readFileSync(LABEL_FILE, 'utf8'), new RegExp(`WORKS_WITH_LABEL = '${LABEL_BEFORE}'`), 'undo restores the source');
assert.equal((await text('.works .label')).trim(), LABEL_BEFORE, 'undo restores the frame');

await page.keyboard.press('Meta+Shift+z');
await wait(SETTLE_MS);
await shot('04-redo');
assert.match(readFileSync(LABEL_FILE, 'utf8'), new RegExp(`WORKS_WITH_LABEL = '${LABEL_AFTER}'`), 'redo writes it again');
assert.equal((await text('.works .label')).trim(), LABEL_AFTER, 'redo restores the new frame');

await page.keyboard.press('Meta+z');
await wait(SETTLE_MS);

await type('a.docs', GUIDE_AFTER);
await shot('05-lower-literal-edited');
const guide = readFileSync(GUIDE_FILE, 'utf8');
assert.ok(guide.includes("{lower('How scope works')}"), 'the literal inside lower() changed and the call stayed');
assert.equal((await text('a.docs')).trim(), GUIDE_AFTER);

await page.keyboard.press('Meta+z');
await wait(SETTLE_MS);
await shot('06-literal-undo');
assert.ok(readFileSync(GUIDE_FILE, 'utf8').includes(`{lower('How scope and Detach work')}`), 'undo restores the literal');
assert.equal((await text('a.docs')).trim(), GUIDE_BEFORE);

await panel.close();
process.exit(0);
