import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { openPhone } from './phone-kit.mts';

const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const SHEET_WAIT_MS = 10_000;
const OLD_WORDS = /coding agent|machine|login|checkout|\+page|install/i;

const { panel, page, shot, errors, screen } = await openPhone({
  env: () => ({ path: [], home: '/none', exists: () => false, appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});

await page.evaluate(`window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Feego', role: 'Asks', provider: 'opencode', instructions: 'Help.' }] }, '*')`);
await page.waitForTimeout(800);
await page.locator('[data-testid="phone-feego"]').tap();
await page.locator('[data-testid="phone-gate"]').waitFor({ state: 'visible', timeout: SHEET_WAIT_MS });
await page.waitForFunction(() => document.querySelector('[data-testid="phone-feego-sheet"]')!.getBoundingClientRect().top <= 1, undefined, { timeout: SHEET_WAIT_MS });

const sheet = page.locator('[data-testid="phone-feego-sheet"]');
const words = await sheet.innerText();
assert.ok(words.includes('Feego needs a hand from your computer'), 'the title says what is needed');
assert.ok(words.includes('Connect Claude or ChatGPT on your computer, then come back.'), 'one plain sentence');
assert.ok(words.includes('how to do it'), 'one button');
assert.ok(!OLD_WORDS.test(words), 'none of the old words');
assert.equal(await page.locator('[data-testid="ai-input"]').isVisible(), false, 'the composer is hidden');
assert.equal(await page.locator('[data-testid="phone-gate-button"]').evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(255, 81, 0)', 'the button is orange');

const covered = await page.evaluate((height) => document.elementFromPoint(195, height - 20)?.closest('[data-testid="phone-feego-sheet"]') !== null, screen.height);
assert.ok(covered, 'the chat covers the bar to the very bottom');
await shot('g1-no-agent');

assert.deepEqual(errors, [], 'no page errors');
await panel.close();
console.log('phone feego gate ok');
