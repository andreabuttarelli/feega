import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_AGENTS } from '../src/agents/agent-def.ts';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { ToView } from '../src/messages.ts';
import { openPanel } from './harness.mts';

const AGENTS = DEFAULT_AGENTS.map((def) => ({ ...def, provider: 'opencode' }));
const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const PRICING = '[data-testid="canvas-frame"][data-key="/pricing::desktop"]';
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(APP, undefined, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
  agents: async () => AGENTS,
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page } = panel;
await page.evaluate((m) => window.postMessage(m, '*'), { kind: ToView.AgentDefs, agents: AGENTS });
const outlines = page.locator('[data-testid=pick-outline]');
const chip = page.locator('[data-testid=ai-chip]');
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const inCard = (selector: string) => page.frameLocator(`${PRICING} iframe`).locator(selector);
const elementCentre = async (selector: string, nth: number) => {
  const box = (await inCard(selector).nth(nth).boundingBox())!;

  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

await page.locator('[data-testid="layers-tab"]').click();
await page.locator('[data-testid="page-row"]').first().waitFor();
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid="pages-canvas"]').waitFor();
await page.waitForFunction(() => document.querySelectorAll('[data-testid="canvas-frame"]').length >= 3, undefined, { timeout: 60_000 });
await page.keyboard.press('0');
await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="canvas-frame"] iframe')].some((f) => f.getAttribute('data-ready') === 'true'), undefined, { timeout: 60_000 });
await page.waitForTimeout(2500);
assert.equal(await page.locator('[data-testid=flows-empty]').count(), 0, 'the Add flows hint is hidden by default');
assert.equal(await page.locator('[data-testid=canvas-chip]').count(), 0, 'state and branch chips are hidden by default');
assert.equal(await page.locator('[data-testid=problems]').count(), 0, 'the problems list is hidden by default');
await shot('1-overview');

const aboutFrame = page.locator('[data-testid="canvas-frame"][data-key="/about::desktop"]');
const aboutBefore = (await aboutFrame.boundingBox())!;
const title = (await page.locator('[data-testid=canvas-row]', { hasText: '/about' }).boundingBox())!;
await page.mouse.move(title.x + title.width - 10, title.y + title.height / 2);
await page.mouse.down();
await page.mouse.move(title.x + title.width - 10, title.y + title.height / 2 + 60, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(300);
const aboutAfter = (await aboutFrame.boundingBox())!;
assert.ok(Math.abs(aboutAfter.y - aboutBefore.y - 60) < 4, 'dragging the title moves the card');
await page.keyboard.press('Escape');

const camera = async () => (await page.locator(PRICING).boundingBox())!;
const first = await elementCentre('h2', 0);
const cameraBefore = await camera();
await shot('2a-before-click');
await page.mouse.click(first.x, first.y);
await outlines.first().waitFor({ timeout: 15_000 });
await page.waitForTimeout(1200);
assert.equal(await outlines.count(), 1, 'one click on an element selects it');
assert.equal(await page.locator('[data-testid=chat-dock]').count(), 0, 'a click does not open the chat');
assert.deepEqual(await camera(), cameraBefore, 'a click does not move the canvas');
await shot('2b-after-click');

await page.locator('[data-testid=rail-agent]').first().click();
await chip.waitFor({ timeout: 15_000 });
await shot('2c-chat-opened');

const second = await elementCentre('h2', 1);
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
await page.keyboard.press('0');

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
