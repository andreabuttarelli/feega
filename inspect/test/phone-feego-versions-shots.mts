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

const { panel, page, shot, inPage, errors, screen, engine, key, root } = await openPhone({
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


import { createVariant, writeOverride } from '../../packages/source-map/src/variants-store.ts';
import { ProposalState } from '../src/host/proposals/proposal.ts';
import { saveProposal } from '../src/host/proposals/proposal-store.ts';

const PAGE = 'src/routes/+page.svelte';
const pageText = (heading: string) => `<h1>${heading}</h1>\n<p>Briefs, timelines and assets.</p>\n<a href="/pricing" class="cta">Start free</a>\n`;

const makeVersion = async (n: number, line: string, heading: string) => {
  const made = await createVariant(root, { name: `designer v${n}`, routes: ['/'] });
  await writeOverride(root, made.id, PAGE, pageText(heading));
  await saveProposal(root, { id: `ver${n}`, agent: 'designer', project: 'site', route: '/', line, variant: made.id, signal: { kind: 'chat-edit', fingerprint: made.id }, state: ProposalState.Ready, at: `2026-12-23T10:0${n}:00Z` });
};

await page.evaluate(`window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Feego', role: 'Asks', provider: 'opencode', instructions: 'Help.' }] }, '*')`);
await page.waitForTimeout(800);
await makeVersion(1, 'Edited +page.svelte', 'Bigger and round');
await makeVersion(2, 'Edited +page.svelte', 'Full width');

const peek = page.locator('[data-testid="phone-versions-peek"]');
await peek.waitFor({ timeout: TURN_MS });
assert.ok((await peek.innerText()).includes('Two new versions are ready'), 'the pill says two versions are ready');
await shot('v1-peek');

await tap(page.locator('[data-testid="phone-versions-see"]'));
await opened();
await page.locator('[data-testid="phone-version"]').first().waitFor({ timeout: SHEET_WAIT_MS });
assert.equal(await page.locator('[data-testid="phone-version"]').count(), 2, 'two cards');
await page.waitForTimeout(4000);
await shot('v2-cards');
console.log('pictures', await page.locator('[data-testid="phone-version"] img').count());
await panel.close();
