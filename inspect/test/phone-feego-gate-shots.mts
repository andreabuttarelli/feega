import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { openPhone } from './phone-kit.mts';

const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const SHEET_WAIT_MS = 10_000;

const { panel, page, shot, errors, screen } = await openPhone({
  env: () => ({ path: [], home: '/none', exists: () => false, appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});

await page.evaluate(`window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Feego', role: 'Asks', provider: 'opencode', instructions: 'Help.' }] }, '*')`);
await page.waitForTimeout(800);
await page.locator('[data-testid="phone-feego"]').tap();
await page.locator('[data-testid="provider-choice"]').waitFor({ state: 'visible', timeout: SHEET_WAIT_MS });
await page.waitForFunction(() => document.querySelector('[data-testid="phone-feego-sheet"]')!.getBoundingClientRect().top <= 1, undefined, { timeout: SHEET_WAIT_MS });

const sheet = page.locator('[data-testid="phone-feego-sheet"]');
const words = await sheet.innerText();
assert.ok(words.includes('who should I think with?'), 'the question');
assert.ok(words.includes('nothing to install'), 'Feega is offered');
assert.ok(words.includes('install these on your computer'), 'installing happens on the computer');
assert.equal(await page.locator('[data-testid="ai-input"]').isVisible(), true, 'the composer stays, so a message can wait');

const covered = await page.evaluate((height) => document.elementFromPoint(195, height - 20)?.closest('[data-testid="phone-feego-sheet"]') !== null, screen.height);
assert.ok(covered, 'the chat covers the bar to the very bottom');
await shot('g1-providers');

assert.deepEqual(errors, [], 'no page errors');
await panel.close();
console.log('phone feego providers ok');
