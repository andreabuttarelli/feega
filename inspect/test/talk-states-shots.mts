import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { HelperEventKind, type HelperEvent } from '../src/host/dictation/dictation-events.ts';
import { EngineFailure, FailureKind } from '../src/host/dictation/engine-order.ts';
import { openPanel } from './harness.mts';

process.env.FEEGA_NO_AUTO_SETUP = '1';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const SPOKEN = ['make', 'this', 'one', 'bigger'];
const WORD_MS = 450;
const CROP_PADDING = 150;
mkdirSync(SHOTS, { recursive: true });

enum Scenario {
  Live,
  Unheard,
  NotReady,
  Denied
}

let scenario = Scenario.Live;

const spawn = async (on: (event: HelperEvent) => void) => {
  const timers: NodeJS.Timeout[] = [];
  timers.push(setTimeout(() => on({ kind: HelperEventKind.Ready, live: true }), 100));
  SPOKEN.forEach((_, at) => timers.push(setTimeout(() => on({ kind: HelperEventKind.Text, text: SPOKEN.slice(0, at + 1).join(' '), final: false, segments: [] }), 300 + at * WORD_MS)));

  return { stop: () => (timers.forEach(clearTimeout), void setTimeout(() => on({ kind: HelperEventKind.Exit }), 100)) };
};

const transcribe = async () => {
  if (scenario === Scenario.Unheard) {
    throw new EngineFailure(FailureKind.Service, 'Apple speech: no answer, check the permission prompt');
  }
  if (scenario === Scenario.Denied) {
    throw new EngineFailure(FailureKind.Permission, 'Apple speech: denied');
  }

  return scenario === Scenario.NotReady ? null : { text: 'make this one bigger', segments: [] };
};

const panel = await openPanel(APP, undefined, undefined, undefined, { voice: { spawn, transcribe, stream: () => () => undefined, audioFile: 'audio.caf' } });
const { page } = panel;
const talkButton = page.locator('[data-testid=talk-button]');
const dot = page.locator('[data-testid=talk-dot]');
const notice = page.locator('[data-testid=talk-notice]');

const shot = async (name: string) => {
  const box = (await talkButton.boundingBox())!;
  await page.screenshot({ path: join(SHOTS, `${name}.png`), clip: { x: Math.max(0, box.x - CROP_PADDING), y: Math.max(0, box.y - 90), width: box.width + CROP_PADDING * 2, height: 150 } });
  await page.screenshot({ path: join(SHOTS, `${name}-full.png`) });
};

await page.locator('[data-testid="layers-tab"]').click();
await page.locator('[data-testid="page-row"]').first().waitFor();
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid="pages-canvas"]').waitFor();
await page.waitForFunction(() => document.querySelectorAll('[data-testid="canvas-frame"]').length >= 1, undefined, { timeout: 90_000 });
await page.keyboard.press('0');
await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="canvas-frame"] iframe')].some((f) => f.getAttribute('data-ready') === 'true'), undefined, { timeout: 90_000 });
await page.waitForTimeout(2500);
const firstFrame = page.frameLocator('[data-testid="canvas-frame"] iframe').first().locator('h1, h2, p, a').first();
const first = (await firstFrame.boundingBox())!;
await page.mouse.click(first.x + first.width / 2, first.y + first.height / 2);
await page.waitForTimeout(1200);
await page.keyboard.press('Escape');
await page.locator('[data-testid=frame-edit]').first().click({ force: true });
await page.waitForTimeout(6000);

await talkButton.click();
await dot.waitFor({ timeout: 10_000 });
await page.waitForFunction(() => /bigger/.test(document.querySelector('[data-testid=talk-live]')?.textContent ?? ''), undefined, { timeout: 10_000 });
await page.waitForTimeout(300);
await shot('1-recording-live-bubble');
await page.keyboard.press('Escape');
await dot.waitFor({ state: 'detached', timeout: 5000 });

const stoppedWith = async (next: Scenario, name: string) => {
  scenario = next;
  await talkButton.click();
  await dot.waitFor({ timeout: 10_000 });
  await page.waitForTimeout(800);
  await talkButton.click();
  await notice.waitFor({ timeout: 10_000 });
  await page.waitForTimeout(400);
  await shot(name);
  assert.ok((await notice.innerText()).length > 0, `${name} shows a notice`);
  await notice.click();
  await notice.waitFor({ state: 'detached', timeout: 5000 });
};

await stoppedWith(Scenario.Unheard, '2-error-notice-centred');
await stoppedWith(Scenario.NotReady, '3-not-ready');
await stoppedWith(Scenario.Denied, '4-denied');
await panel.close();
