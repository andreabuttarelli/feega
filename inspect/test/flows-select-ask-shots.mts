import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const PRICING = '[data-testid="canvas-frame"][data-key="/pricing::desktop"]';
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(APP, undefined, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page } = panel;
const outlines = page.locator('[data-testid=pick-outline]');
const chip = page.locator('[data-testid=ai-chip]');
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const inCard = (selector: string) => page.frameLocator(`${PRICING} iframe`).locator(selector);
const elementCentre = async (selector: string, nth: number) => {
  const box = (await inCard(selector).nth(nth).boundingBox())!;

  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

await page.locator('[data-testid="pages-tab"]').click();
await page.locator('[data-testid="page-row"]').first().waitFor();
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid="pages-canvas"]').waitFor();
await page.waitForFunction(() => document.querySelectorAll('[data-testid="canvas-frame"]').length >= 3, undefined, { timeout: 60_000 });
await page.locator('[data-testid="canvas-fit"]').click();
await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="canvas-frame"] iframe')].some((f) => f.getAttribute('data-ready') === 'true'), undefined, { timeout: 60_000 });
await page.waitForTimeout(2500);
await shot('1-overview');

const pricingIframe = page.locator(`${PRICING} iframe`);
if ((await pricingIframe.count()) === 0) {
  await page.locator(`${PRICING} [data-testid=canvas-open]`).click({ position: { x: 3, y: 3 } });
  await pricingIframe.waitFor({ timeout: 30_000 });
  await page.waitForTimeout(2500);
  await page.keyboard.press('Escape');
}

const first = await elementCentre('article', 0);
await page.mouse.click(first.x, first.y);
await chip.waitFor({ timeout: 15_000 }).catch(async (e) => (await shot('fail-chip'), console.log(await page.locator('body').innerText().then((t) => t.slice(0, 600))), Promise.reject(e)));
assert.equal(await outlines.count(), 1, 'one click on an element selects it');
await shot('2-element-side-chat');

const second = await elementCentre('article', 1);
await page.keyboard.down('Shift');
await page.mouse.click(second.x, second.y);
await page.keyboard.up('Shift');
await page.waitForTimeout(1500);
await shot('3-two-elements');
console.log('outlines', await outlines.count(), second);
await page.waitForFunction(() => document.querySelectorAll('[data-testid=pick-outline]').length === 2);
await shot('3-two-elements');

const before = (await outlines.first().boundingBox())!;
await page.locator('[data-testid="pages-canvas"]').hover();
await page.keyboard.down('Control');
await page.mouse.wheel(0, 250);
await page.keyboard.up('Control');
await page.waitForTimeout(600);
const after = (await outlines.first().boundingBox())!;
assert.ok(after.width < before.width, 'the outline follows the zoom');
await shot('4-zoomed-out');
await page.locator('[data-testid="canvas-fit"]').click();

const input = page.locator('[data-testid=ai-input], textarea').last();
await input.fill('echo make these two plans the same height');
await input.press('Enter');
await page.locator('.agent', { hasText: 'same height' }).waitFor({ timeout: 15_000 });
const received = (await page.locator('.agent').allInnerTexts()).join('\n---\n');
console.log('AGENT RECEIVED:\n', received);
assert.match(received, /source: src\/routes\/pricing\/\+page\.svelte:\d+:\d+/);
assert.match(received, /page: \/pricing/);
assert.match(received, /breakpoint: Desktop/);
await shot('5-agent-received');

await page.keyboard.press('Escape');
await page.waitForTimeout(200);
await panel.close();
