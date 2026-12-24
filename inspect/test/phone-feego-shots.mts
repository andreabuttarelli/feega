import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
const STRIP_MAX_PX = 200;
const INPUT_FONT_PX = 16;

const PROMPT_LOG = join(tmpdir(), `phone-d-prompts-${process.pid}.log`);

let fakeArgs = [FAKE, `log=${PROMPT_LOG}`];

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
  await page.waitForFunction(() => document.querySelector('[data-testid="phone-feego-sheet"]')!.getBoundingClientRect().top <= 1, undefined, { timeout: SHEET_WAIT_MS });
  await page.waitForTimeout(400);
};

const ready = () => page.locator('[data-testid="phone-composer"][data-state="ready"]').waitFor({ timeout: TURN_MS });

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
const full = await box(sheet);
assert.equal(Math.round(full.y), 0, 'the chat opens over the top bar');
assert.equal(Math.round(full.height), screen.height, 'the chat opens at full height');
const body = await sheet.innerText();
assert.ok(!/tell us about you/i.test(body), 'the profile questions never show in the phone chat');
assert.ok(await page.locator('[data-testid="ai-empty"]').count(), 'the empty state shows');
assert.ok(body.includes('what do you want to change?'), 'the empty state asks one plain question');
assert.ok(body.includes('make the button easier to notice'), 'there are things to try in plain words');
assert.equal(await page.locator('[data-testid="ai-model-chip"]:visible, [data-testid="ai-agent"]:visible').count(), 0, 'no agent or model button in view');
await shot('f1-open');

for (const id of ['feego-close', 'ai-history', 'ai-send', 'ai-more']) {
  const target = await box(page.locator(`[data-testid="${id}"]`).first());
  assert.ok(target.width >= TARGET_PX - 1 && target.height >= TARGET_PX - 1, `${id} is a ${TARGET_PX} px target, got ${target.width}x${target.height}`);
}
assert.equal(await input.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)), INPUT_FONT_PX, 'the input is 16 px so iOS does not zoom');

await tap(page.locator('[data-testid="ai-more"]'));
assert.ok(await page.locator('[data-testid="ai-more-tray"]').isVisible(), 'the plus opens the tools');
const trayText = await page.locator('[data-testid="ai-more-tray"]').innerText();
assert.ok(trayText.includes('add a picture') && trayText.includes('advanced'), 'the tray speaks in words');
assert.equal(await page.locator('[data-testid="ai-plus"]').isVisible(), false, 'no second plus');
assert.ok(!/Sonnet|Medium/.test(trayText.split('advanced')[0]), 'the model is folded under advanced');
const bar = await box(page.locator('[data-testid="phone-composer"]'));
assert.ok(Math.abs(bar.x - 20) <= 1 && Math.abs(screen.width - (bar.x + bar.width) - 20) <= 1, 'the composer has the margins of the messages');
await shot('f1b-tools');
await tap(page.locator('[data-testid="ai-more"]'));

await tap(input);
await page.setViewportSize({ width: screen.width, height: screen.height - KEYBOARD_PX });
await page.waitForTimeout(600);
const typing = await box(sheet);
assert.ok(typing.y + typing.height <= screen.height - KEYBOARD_PX + 1, 'the chat sits above the keyboard');
const composer = await box(page.locator('[data-testid="phone-composer"]'));
assert.ok(composer.y + composer.height <= screen.height - KEYBOARD_PX + 1, 'the composer is above the keyboard');
await input.fill('Make the headline shorter and keep it friendly, then check the pricing page too');
await shot('f2-writing');
const wide = await box(input);
const circles = await box(page.locator('[data-testid="ai-send"]'));
assert.ok(wide.width > composer.width * 0.8, 'a long text takes the full width');
assert.ok(circles.y >= wide.y + wide.height - 1, 'the circles go under the long text');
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

await ask('write src/lib/note.txt');
const allow = page.locator('[data-testid="ai-option"]', { hasText: 'allow' });
await allow.waitFor({ timeout: TURN_MS });
assert.ok((await page.locator('[data-testid="ai-permission"]').innerText()).includes('Feego wants to change note'), 'the permission says what Feego wants to change');
assert.ok(await page.locator('[data-testid="ai-option"]', { hasText: 'not now' }).count(), 'the other choice is not now');
const allowBox = await box(allow);
assert.ok(allowBox.height >= TARGET_PX - 1, `the permission button is a ${TARGET_PX} px target, got ${allowBox.height}`);
await noSideways('permission');
await shot('f5-permission');
await tap(allow);
await page.locator('[data-testid="ai-changed"]').last().waitFor({ timeout: TURN_MS });
await ready();
assert.equal(await page.locator('[data-testid="ai-changed"]').last().innerText(), '1 file changed', 'a file that is not a page is counted');
assert.equal(await page.locator('[data-testid="ai-see-it"]').count(), 0, 'there is nothing to see for it');
assert.ok(await page.locator('[data-testid="ai-undo"]').count(), 'the change can be undone');

await ask('write src/routes/about/+page.svelte');
await allow.last().waitFor({ timeout: TURN_MS });
await tap(allow.last());
const seeIt = page.locator('[data-testid="ai-see-it"]').last();
await seeIt.waitFor({ timeout: TURN_MS });
await ready();
assert.equal(await page.locator('[data-testid="ai-changed"]').last().innerText(), 'about changed', 'the row names the page that changed');
await shot('f6-answer-see-it');

await tap(seeIt);
await page.waitForTimeout(700);
const strip = await box(sheet);
assert.ok(strip.height <= STRIP_MAX_PX, `see it lowers the chat to a strip, got ${strip.height}`);
assert.ok(strip.y + strip.height >= screen.height - 1, 'the strip sits at the bottom');
const stripText = await sheet.innerText();
assert.ok(stripText.includes('about changed') && stripText.includes('undo'), 'the strip shows the last line of Feego with undo');
assert.ok(!stripText.includes('write src/routes'), 'the strip does not show the message of the person');
await ask('edits src/routes/+page.svelte');
await inPage().locator('h1').getByText('step 2').waitFor({ timeout: TURN_MS });
await ready();
const seen = await box(inPage().locator('h1').first());
assert.ok(seen.y + seen.height < strip.y, 'the changed element is on the page above the strip');
await shot('f7-strip-with-page');

await tap(page.locator('[data-testid="feego-lift"]'));
await page.waitForTimeout(600);
assert.equal(Math.round((await box(sheet)).height), screen.height, 'a tap on the strip brings back full screen');

await tap(page.locator('[data-testid="feego-close"]'));
await page.waitForTimeout(500);
assert.equal(await sheet.isVisible(), false, 'the arrow closes the chat');
await tap(page.locator('[data-testid="phone-feego"]'));
await opened();
assert.ok((await page.locator('[data-testid="ai-see-it"]').count()) > 0, 'the chat kept its messages after closing');

await page.goBack();
await page.waitForTimeout(500);
assert.equal(await sheet.isVisible(), false, 'the back gesture closes the chat');
await tap(page.locator('[data-testid="phone-feego"]'));
await opened();

const grab = await box(page.locator('[data-testid="feego-grab"]'));
await pullDown({ x: grab.x + grab.width / 2, y: grab.y + 20 }, PULL_PX);
await page.waitForTimeout(500);
assert.equal(await sheet.isVisible(), false, 'a swipe down from the top closes the chat');

await tap(page.locator('[data-testid="phone-mode"]'));
const title = inPage().locator('h1').first();
const at = (await title.boundingBox())!;
await page.touchscreen.tap(at.x + 20, at.y + 10);
await page.waitForTimeout(1200);
await page.locator('input[aria-label="Ask Feego"]').fill('make it shorter');
await tap(page.locator('[data-testid="phone-ask-send"]'));
await opened();
await page.waitForFunction(() => (document.querySelector('[data-testid="ai-input"]') as HTMLTextAreaElement | null)?.value === 'make it shorter', undefined, { timeout: SHEET_WAIT_MS });
await page.locator('[data-testid="ai-chip"]').waitFor({ timeout: SHEET_WAIT_MS });
assert.equal(await page.locator('[data-testid="ai-chip"]').innerText(), 'heading', 'the chip names the element, not the page');
const chipRemove = await box(page.locator('[data-testid="ai-chip"] button'));
const reach = TARGET_PX / 2 - 1;
for (const [dx, dy] of [[reach, 0], [-reach, 0], [0, reach], [0, -reach]]) {
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-testid="ai-chip"] button') !== null, [chipRemove.x + chipRemove.width / 2 + dx, chipRemove.y + chipRemove.height / 2 + dy]);
  assert.ok(hit, `a touch ${dx},${dy} px from the chip remove button still lands on it`);
}
await shot('f8-chip');
await tap(page.locator('[data-testid="ai-send"]'));
await page.waitForFunction(() => document.querySelectorAll('[data-testid="ai-changed"], [data-testid="ai-thinking"], [data-testid="ai-cancel"]').length >= 0 && !document.querySelector('[data-testid="ai-cancel"]'), undefined, { timeout: TURN_MS });
await page.waitForTimeout(1500);
const lastPrompt = readFileSync(PROMPT_LOG, 'utf8').trim().split('\n').pop()!;
assert.ok(lastPrompt.includes('make it shorter'), 'the agent got the words');
assert.ok(/selector: h1/.test(lastPrompt), 'the agent got the heading, not the page');

fakeArgs = [FAKE, 'die=The agent stopped before it could answer'];
await tap(page.locator('[data-testid="ai-history"]'));
await tap(page.locator('[data-testid="ai-new-chat"]'));
await page.waitForTimeout(800);
await ready();
await ask('hello');
await page.getByText('Feego stopped before answering').waitFor({ timeout: TURN_MS });
assert.ok(await page.getByRole('button', { name: 'try again' }).count(), 'the error offers try again');
assert.ok(!/opencode|claude|codex/i.test(await sheet.innerText()), 'no agent names in the error');
await noSideways('error');
await shot('f9-error');

assert.deepEqual(errors, [], 'no page errors');
await panel.close();
console.log(`phone feego ok (${engine} ${key})`);
