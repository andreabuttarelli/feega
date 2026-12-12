import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(APP, undefined, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page, frame } = panel;
const field = page.locator('[data-testid=quick-ask-input]');
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });

const centre = async (selector: string, nth: number) => {
  const box = (await frame.locator(selector).nth(nth).boundingBox())!;
  const outer = (await page.locator('[data-testid=app-frame]').boundingBox())!;
  return { x: box.x - outer.x + box.width / 2, y: box.y - outer.y + 20, box, outer };
};

assert.equal(await field.count(), 0, 'nothing selected, no field');
const first = await centre('section article', 0);
await page.mouse.click(first.outer.x + first.x, first.outer.y + first.y);
await field.waitFor({ timeout: 10_000 });
assert.equal(await field.getAttribute('placeholder'), 'Ask the agent about this…');
await shot('1-single');

const second = await centre('section article', 1);
await page.keyboard.down('Shift');
await page.mouse.click(second.outer.x + second.x, second.outer.y + second.y);
await page.keyboard.up('Shift');
await page.waitForTimeout(500);
await shot('2-multi');

await field.fill('echo make these cards the same height');
await shot('3-typed');
await field.press('Enter');
await page.locator('[data-testid=ai-tab]').click();
await page.locator('.agent', { hasText: 'make these cards the same height' }).waitFor({ timeout: 15_000 });
assert.equal(await field.count(), 0, 'the field closes after Enter');
await shot('4-thread');

await page.locator('[data-testid=changes-tab]').click();
await field.count();
const third = await centre('section article', 2);
await page.mouse.click(third.outer.x + third.x, third.outer.y + third.y);
await field.waitFor({ timeout: 10_000 });
await field.fill('write src/links.js');
await field.press('Enter');
await page.locator('[data-testid=quick-ask-running]').waitFor({ timeout: 15_000 });
await page.locator('[data-testid=changes-tab]').click();
await shot('5-running');
await page.locator('[data-testid=quick-ask-running]').click();
await page.locator('[data-testid=ai-permission]').waitFor({ timeout: 10_000 });
await shot('6-opened-chat');

await page.locator('[data-testid=layers-tab], [data-testid=ai-tab]').first().waitFor();
await page.keyboard.press('Escape');
await page.locator('[data-testid=changes-tab]').click();
const again = await centre('section article', 0);
await page.mouse.click(again.outer.x + again.x, again.outer.y + again.y);
await field.waitFor({ timeout: 10_000 });
const second2 = await centre('section article', 1);
await page.keyboard.down('Shift');
await page.mouse.click(second2.outer.x + second2.x, second2.outer.y + second2.y);
await page.keyboard.up('Shift');
await page.waitForTimeout(800);
await field.fill('make these cards the same height');
await page.waitForTimeout(300);
await shot('7-placement');
await shot('10-above');
const tops = await page.locator('.picked .tags').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
const pillBox = (await page.locator('[data-testid=quick-ask]').boundingBox())!;
console.log('label tops', tops, 'pill bottom', pillBox.y + pillBox.height);
assert.ok(pillBox.y + pillBox.height <= Math.min(...tops) - 7.5, 'the pill clears the breadcrumb label');
const bar = (await page.locator('[data-testid=quick-ask]').boundingBox())!;
await page.screenshot({ path: join(SHOTS, '11-ring-mask.png'), clip: { x: bar.x - 40, y: bar.y - 30, width: bar.width + 80, height: 130 } });
await field.fill('');
const box = async (id: string) => (await page.locator(`[data-testid=${id}]`).boundingBox())!;
const pill = await box('quick-ask');
const input = await box('quick-ask-input');
const send = await box('quick-ask-send');
const mid = (b: { y: number; height: number }) => b.y + b.height / 2;
console.log('pill height', pill.height, 'centre offsets input', mid(input) - mid(pill), 'send', mid(send) - mid(pill), 'send height', send.height);
await field.focus();
await page.screenshot({ path: join(SHOTS, '9-centered.png'), clip: { x: pill.x - 20, y: pill.y - 10, width: 360, height: pill.height + 20 } });
await field.fill('Centred text');
await page.screenshot({ path: join(SHOTS, '9b-centered-typed.png'), clip: { x: pill.x - 20, y: pill.y - 10, width: 360, height: pill.height + 20 } });
if (process.env.FRAMES) {
  mkdirSync(process.env.FRAMES, { recursive: true });
  for (let i = 0; i < 80; i++) {
    await page.screenshot({ path: join(process.env.FRAMES, `f${String(i).padStart(3, '0')}.png`), clip: { x: bar.x - 40, y: bar.y - 30, width: bar.width + 80, height: 130 } });
    await page.waitForTimeout(50);
  }
}
await panel.close();
process.exit(0);
