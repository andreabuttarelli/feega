import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const TURN_MS = 6000;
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

await input.fill(`slow ${TURN_MS}`);
await input.press('Enter');
await page.locator('[data-testid=ai-activity], [data-testid=ai-thinking]').first().waitFor({ timeout: 10_000 });

await input.fill('also make the heading smaller');
await input.press('Enter');
await input.fill('a typo, I meant the footer');
await input.press('Enter');
await input.fill('and change the button to blue');
await input.press('Enter');
await queued.nth(2).waitFor({ timeout: 5_000 });
assert.equal(await input.isEnabled(), true, 'the composer stays enabled while the agent works');

await queued.nth(1).locator('[data-testid=ai-queued-remove]').click();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=ai-queued]').length === 2);

await queued.nth(0).locator('[data-testid=ai-queued-edit]').click();
await page.locator('[data-testid=ai-queued-input]').fill('also make the heading smaller, in the footer too');
await page.locator('[data-testid=ai-queued-input]').press('Enter');
await page.waitForFunction(() => document.querySelector('[data-testid=ai-queued] p')?.textContent?.includes('footer too'));
assert.equal(await queued.count(), 2, 'two messages are queued');
await page.screenshot({ path: join(SHOTS, '1-working-two-queued.png') });

await page.waitForFunction(() => document.querySelectorAll('[data-testid=ai-queued]').length === 0, undefined, { timeout: TURN_MS + 10_000 });
await page.locator('.user p', { hasText: 'footer too' }).waitFor({ timeout: 10_000 });
const delivered = await page.locator('.user p', { hasText: 'footer too' }).innerText();
assert.ok(delivered.includes('and change the button to blue'), 'both messages arrive together as one prompt');
assert.ok(!delivered.includes('a typo'), 'the removed message is not delivered');
await page.locator('.agent', { hasText: 'Hello' }).waitFor({ timeout: 10_000 });
await page.screenshot({ path: join(SHOTS, '2-after-delivery.png') });

await panel.close();
process.exit(0);
