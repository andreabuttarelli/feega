import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const STEP_MS = 4000;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(APP, undefined, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page } = panel;
const queued = page.locator('[data-testid=ai-queued]');
const input = page.locator('[data-testid=ai-input]');

await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(800);
await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'opencode', instructions: 'Cut filler.' }] }, '*'));
await panel.pickAt('h1');
await page.waitForTimeout(600);
await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });

await input.fill(`steps ${STEP_MS}`);
await input.press('Enter');
await page.locator('.agent', { hasText: 'one' }).waitFor({ timeout: 10_000 });

await input.fill('also make the heading smaller');
await input.press('Enter');
await input.fill('and change the button to blue');
await input.press('Enter');
await queued.nth(1).waitFor({ timeout: 5_000 });
assert.equal(await queued.nth(0).locator('.queued-label').innerText(), 'Sending at next step…');
await page.screenshot({ path: join(SHOTS, '1-sending-at-next-step.png') });

await page.waitForFunction(() => document.querySelectorAll('[data-testid=ai-queued]').length === 0, undefined, { timeout: STEP_MS + 10_000 });
const delivered = page.locator('.user p', { hasText: 'also make the heading smaller' });
await delivered.waitFor({ timeout: 10_000 });
assert.ok((await delivered.innerText()).includes('and change the button to blue'), 'both messages arrive together');
const order = await page.evaluate(() => [...document.querySelectorAll('.user:not(.queued), .agent')].filter((el) => (el.textContent ?? '').trim() !== '').map((el) => `${el.classList.contains('agent') ? 'agent' : 'user'}:${(el.textContent ?? '').trim().slice(0, 20)}`));
assert.deepEqual(order.slice(0, 3).map((o) => o.split(':')[0]), ['user', 'agent', 'user'], 'delivered in the thread after what the agent had said, not at the end');
await page.screenshot({ path: join(SHOTS, '2-delivered-in-place.png') });

await panel.close();
process.exit(0);
