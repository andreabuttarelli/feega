import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const FIXTURE = process.env.FIXTURE ?? 'sveltekit-tailwind';
const OUT = process.env.SHOTS_DIR ?? join(tmpdir(), 'breakpoint-edit');
const SITE = fileURLToPath(new URL(`./fixtures/${FIXTURE}`, import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const PAGE = 'src/routes/+page.svelte';
const DEVICES = ['desktop', 'tablet', 'phone'];
const PADDING = '80';
const SETTLE_MS = 6000;
const WRITE_MS = 4000;

const root = mkdtempSync(join(tmpdir(), 'breakpoint-edit-'));
mkdirSync(OUT, { recursive: true });
cpSync(SITE, root, { recursive: true, filter: (from) => !from.includes('node_modules') && !from.includes('.svelte-kit') });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, 'svelte.config.js'), 'export default {};\n');
const file = join(root, PAGE);
const original = readFileSync(file, 'utf8');

const panel = await openPanel(root, DARK, undefined, undefined, { opensOnFlows: true });
const { page } = panel;
await page.setViewportSize({ width: 3800, height: 1100 });
const frameOf = (device: string) => page.locator(`[data-testid=canvas-frame][data-key="/::${device}"]`);
const bodyOf = (device: string) => frameOf(device).locator('iframe.shown').first().contentFrame().locator('body');
const paddingOf = (device: string) => bodyOf(device).evaluate((body) => getComputedStyle(body.ownerDocument.querySelector('#title')!).paddingLeft);
const frames = async () => Object.fromEntries(await Promise.all(DEVICES.map(async (d) => [d, await paddingOf(d)])));
const shots = (tag: string) => Promise.all(DEVICES.map((d) => frameOf(d).screenshot({ path: join(OUT, `${tag}-${d}.png`) })));

await page.locator('[data-testid=page-row]').first().waitFor({ timeout: 120_000 });
await page.waitForTimeout(SETTLE_MS);
await page.locator('[data-testid=page-row]').first().click();
await page.getByRole('button', { name: '+ Tablet' }).click().catch(() => undefined);
for (const device of DEVICES) {
  await frameOf(device).locator('iframe.shown').waitFor({ state: 'attached', timeout: 60_000 });
}
await page.mouse.move(0, 0);
await page.waitForTimeout(SETTLE_MS / 2);

const before = await frames();
await shots('before');

const title = frameOf('tablet').locator('iframe.shown').first().contentFrame().locator('#title');
const box = (await title.boundingBox())!;
await page.mouse.click(box.x + 20, box.y + box.height / 2);
await page.waitForTimeout(1500);
const badge = await page.locator('[data-testid=breakpoint-badge]').textContent().catch(() => null);
console.log('badge', badge);

const field = page.locator('[data-row="padding"] input').first();
await field.waitFor({ timeout: 5000 });
await field.fill(PADDING);
await field.press('Enter');
const during = await frames();
await page.waitForTimeout(WRITE_MS);
const after = await frames();
await shots('after');

const written = readFileSync(file, 'utf8');
console.log(JSON.stringify({ before, during, after }, null, 2));
console.log('source diff');
console.log(written.split('\n').filter((line, i) => line !== original.split('\n')[i]).join('\n'));

const [desktop, tablet, phone] = DEVICES;
const settled = async (want: Record<string, string>) => {
  for (let turn = 0; turn < 20 && JSON.stringify(await frames()) !== JSON.stringify(want); turn++) {
    await page.waitForTimeout(500);
  }
  return frames();
};
await page.mouse.click(10, 1000);
await page.keyboard.press('Meta+z');
const undone = await settled(before);
console.log('undo', JSON.stringify(undone));
assert.deepEqual(undone, before, 'undo restores every frame');
assert.equal(readFileSync(file, 'utf8'), original, 'undo restores the source');
await page.keyboard.press('Meta+Shift+z');
const redone = await settled(after);
console.log('redo', JSON.stringify(redone));
assert.deepEqual(redone, after, 'redo restores the edit on tablet only');
await shots('redo');
assert.equal(after[desktop], before[desktop], 'desktop frame is unchanged');
assert.equal(after[phone], before[phone], 'phone frame is unchanged');
assert.equal(after[tablet], `${PADDING}px`, 'tablet frame changed');
console.log('PASS');
process.exit(0);
