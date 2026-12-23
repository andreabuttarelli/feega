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
const STRIP_MAX_PX = 200;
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
  await page.waitForFunction(() => document.querySelector('[data-testid="phone-feego-sheet"]')!.getBoundingClientRect().top <= 1, undefined, { timeout: SHEET_WAIT_MS });
  await page.waitForTimeout(400);
};

const ready = () => page.locator('[data-testid="phone-composer"][data-state="ready"]').waitFor({ timeout: TURN_MS });

const ask = async (text: string) => {
  await input.fill(text);
  await tap(page.locator('[data-testid="ai-send"]'));
};


await page.evaluate(`window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Feego', role: 'Asks', provider: 'opencode', instructions: 'Help.' }] }, '*')`);
await page.waitForTimeout(800);
await tap(page.locator('[data-testid="phone-feego"]'));
await opened();
await ready();

const allow = page.locator('[data-testid="ai-option"]', { hasText: 'allow' });
for (const turn of [1, 2]) {
  await ask('write src/routes/+page.svelte');
  await allow.last().waitFor({ timeout: TURN_MS });
  await tap(allow.last());
  await page.waitForTimeout(1500);
  await ready();
}
await page.waitForTimeout(3000);
await shot('v1-after-two-turns');
console.log('versions', await page.locator('[data-testid="phone-version"]').count());
await panel.close();
