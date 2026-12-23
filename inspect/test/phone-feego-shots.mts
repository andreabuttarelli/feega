import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import type { Locator } from '@playwright/test';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { openPhone } from './phone-kit.mts';

process.env.FAKE_EDIT_STEPS = '2';
process.env.FAKE_EDIT_PAUSE_MS = '600';

const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const TARGET_PX = 44;
const KEYBOARD_PX = 336;
const SHEET_WAIT_MS = 10_000;
const TURN_MS = 30_000;
const PULL_PX = 160;
const MIN_SHEET_TOP_PX = 200;
const INPUT_FONT_PX = 16;

let fakeArgs = [FAKE];

const { panel, page, shot, inPage, errors, screen, engine, key } = await openPhone({
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: fakeArgs }, deps)
});

const tap = (target: Locator) => target.tap();
const sheet = page.locator('[data-testid="phone-feego-sheet"]');
const input = page.locator('[data-testid="ai-input"]');
const box = async (target: Locator) => (await target.boundingBox())!;

const pullDown = async (from: { x: number; y: number }, dy: number) => {
  if (engine === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const point = (y: number) => [{ x: from.x, y }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(from.y) });
    for (let step = 1; step <= 8; step++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(from.y + (dy * step) / 8) });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return;
  }
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y + dy, { steps: 8 });
  await page.mouse.up();
};

const opened = async () => {
  await sheet.waitFor({ state: 'visible', timeout: SHEET_WAIT_MS });
  await page.waitForFunction(() => document.querySelector('[data-testid="phone-feego-sheet"]')!.getBoundingClientRect().top < window.innerHeight - 100, undefined, { timeout: SHEET_WAIT_MS });
  await page.waitForTimeout(400);
};

const ready = () => page.locator('[data-testid="ai-state"][aria-label="Ready"]').waitFor({ timeout: TURN_MS });

const ask = async (text: string) => {
  await input.fill(text);
  await tap(page.locator('[data-testid="ai-send"]'));
};

const noSideways = async (name: string) => {
  const wide = await sheet.evaluate((root) => [...root.querySelectorAll('*')].filter((el) => !el.closest('pre, .table-wrap') && el.getBoundingClientRect().right > window.innerWidth + 1).map((el) => el.className).slice(0, 5));
  assert.deepEqual(wide, [], `${name}: nothing pushes the chat sideways`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `${name}: the page does not scroll sideways`);
};

await page.evaluate(`window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Feego', role: 'Asks', provider: 'opencode', instructions: 'Help.' }] }, '*')`);
await page.waitForTimeout(800);

assert.equal(await page.locator('[data-testid="phone-feego-sheet"]').count(), 0, 'the chat is not loaded before it is opened');
await tap(page.locator('[data-testid="phone-feego"]'));
await opened();
await ready();
assert.equal(await page.locator('[data-testid="chat-window"]').count(), 0, 'the desktop floating window is not used');
const frameBox = await box(page.locator('[data-testid="app-frame"]'));
const lowTop = (await box(sheet)).y;
assert.ok(lowTop >= MIN_SHEET_TOP_PX, `the page stays visible above the low sheet (sheet top ${lowTop})`);
assert.ok(frameBox.y + frameBox.height > lowTop, 'the page is behind the sheet');
assert.ok(await page.locator('[data-testid="ai-empty"]').count(), 'the empty state shows');
assert.ok((await page.locator('[data-testid="ai-suggestion"]').count()) >= 2, 'there are things to try');
await shot('f1-empty');

for (const id of ['feego-close', 'feego-height', 'ai-history', 'ai-send', 'ai-plus']) {
  const target = await box(page.locator(`[data-testid="${id}"]`).first());
  assert.ok(target.width >= TARGET_PX - 1 && target.height >= TARGET_PX - 1, `${id} is a ${TARGET_PX} px target, got ${target.width}x${target.height}`);
}
assert.equal(await input.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)), INPUT_FONT_PX, 'the input is 16 px so iOS does not zoom');

await tap(input);
await page.setViewportSize({ width: screen.width, height: screen.height - KEYBOARD_PX });
await page.waitForTimeout(600);
const typing = await box(page.locator('[data-testid="phone-feego-sheet"]'));
assert.ok(typing.y + typing.height <= screen.height - KEYBOARD_PX + 1, 'the sheet sits above the keyboard');
const composer = await box(page.locator('[role="group"][aria-label="Message composer"]'));
assert.ok(composer.y + composer.height <= screen.height - KEYBOARD_PX + 1, 'the composer is above the keyboard');
await input.fill('Make the headline shorter and keep it friendly, then check the pricing page too');
await shot('f2-writing');
await page.setViewportSize(screen);
await page.waitForTimeout(500);
await input.fill('');

await ask('stream 20');
await page.locator('[data-testid="ai-thinking"], [data-testid="ai-cancel"]').first().waitFor({ timeout: TURN_MS });
await shot('f3-working');
await page.locator('.agent', { hasText: '32px scale.' }).waitFor({ timeout: TURN_MS });
await ready();
await noSideways('long answer');
await shot('f4-long-answer');

await tap(page.locator('[data-testid="feego-height"]'));
await page.waitForTimeout(600);
const tall = await box(sheet);
assert.ok(tall.height > (await box(page.locator('[data-testid="phone-top"]'))).height + 400, 'tall is much taller than low');
await shot('f5-tall');
await tap(page.locator('[data-testid="feego-height"]'));
await page.waitForTimeout(600);

await ask('write src/lib/note.txt');
const allow = page.locator('[data-testid="ai-option"]', { hasText: 'Allow' });
await allow.waitFor({ timeout: TURN_MS });
const allowBox = await box(allow);
assert.ok(allowBox.height >= TARGET_PX - 1, `the permission button is a ${TARGET_PX} px target, got ${allowBox.height}`);
await noSideways('permission');
await shot('f6-permission');
await tap(allow);
await page.locator('[data-testid="ai-changed"]').waitFor({ timeout: TURN_MS });
await ready();

await ask('edits src/routes/+page.svelte');
await inPage().locator('h1').getByText('step 2').waitFor({ timeout: TURN_MS });
await ready();
await shot('f7-answer-with-change');

await tap(page.locator('[data-testid="feego-close"]'));
await page.waitForTimeout(500);
assert.equal(await sheet.isVisible(), false, 'the x closes the sheet');
await tap(page.locator('[data-testid="phone-feego"]'));
await opened();
assert.ok((await page.locator('[data-testid="ai-changed"]').count()) > 0, 'the chat kept its messages after closing');

await page.goBack();
await page.waitForTimeout(500);
assert.equal(await sheet.isVisible(), false, 'the back gesture closes the sheet');
await tap(page.locator('[data-testid="phone-feego"]'));
await opened();

const grab = await box(page.locator('[data-testid="feego-grab"]'));
await pullDown({ x: grab.x + grab.width / 2, y: grab.y + 10 }, PULL_PX);
await page.waitForTimeout(500);
assert.equal(await sheet.isVisible(), false, 'a swipe down closes the sheet');

await tap(page.locator('[data-testid="phone-mode"]'));
const title = inPage().locator('h1').first();
const at = (await title.boundingBox())!;
await page.touchscreen.tap(at.x + 20, at.y + 10);
await page.waitForTimeout(1200);
await tap(page.locator('[data-testid="phone-feego"]'));
await opened();
await page.locator('[data-testid="ai-chip"]').waitFor({ timeout: SHEET_WAIT_MS });
const chipRemove = await box(page.locator('[data-testid="ai-chip"] button'));
const reach = TARGET_PX / 2 - 1;
for (const [dx, dy] of [[reach, 0], [-reach, 0], [0, reach], [0, -reach]]) {
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-testid="ai-chip"] button') !== null, [chipRemove.x + chipRemove.width / 2 + dx, chipRemove.y + chipRemove.height / 2 + dy]);
  assert.ok(hit, `a touch ${dx},${dy} px from the chip remove button still lands on it`);
}
await shot('f8-chip');
await tap(page.locator('[data-testid="ai-chip"] button'));
assert.equal(await page.locator('[data-testid="ai-chip"]').count(), 0, 'the chip can be removed');

fakeArgs = [FAKE, 'die=The agent stopped before it could answer'];
await tap(page.locator('[data-testid="ai-history"]'));
await tap(page.locator('[data-testid="ai-new-chat"]'));
await page.waitForTimeout(800);
await ready();
await ask('hello');
await page.locator('.error, [data-testid="ai-retry"]').first().waitFor({ timeout: TURN_MS });
await noSideways('error');
await shot('f9-error');

assert.deepEqual(errors, [], 'no page errors');
await panel.close();
console.log(`phone feego ok (${engine} ${key})`);
