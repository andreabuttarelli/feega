import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(APP, undefined, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page } = panel;

await panel.pickAt('h1');
await page.waitForTimeout(400);
await page.getByText('skip', { exact: true }).click({ timeout: 3_000 }).catch(() => undefined);
await page.locator('[data-testid=ask-agent-bar]').click();
await page.waitForTimeout(800);
await page.locator('[data-testid=ai-agent]').click();
await page.locator('[data-testid=ai-agent-option][data-agent=opencode]').click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });

const policy = async (id: string) => {
  await page.locator('[data-testid=ai-plus]').click();
  await page.locator('[data-testid=ai-row][data-row=approvals]').click();
  await page.locator(`[data-testid=ai-policy-option][data-policy=${id}]`).click();
};

const send = async (text: string) => {
  await page.locator('[data-testid=ai-input]').fill(text);
  await page.locator('[data-testid=ai-send]').click();
};

await policy('auto');
await send('feega feega_point');
await page.locator('.agent', { hasText: 'ran' }).waitFor({ timeout: 10_000 });
assert.equal(await page.locator('[data-testid=ai-permission]').count(), 0, 'Auto answers feega_point with no card');

await policy('ask');
await send('feega feega_screenshot');
await page.locator('.agent', { hasText: 'ran' }).last().waitFor({ timeout: 10_000 });
assert.equal(await page.locator('[data-testid=ai-permission]').count(), 0, 'Ask answers a read tool of Feega with no card');

await send('feega feega_variant');
await page.locator('[data-testid=ai-permission]').waitFor({ timeout: 10_000 });
const head = await page.locator('[data-testid=ai-permission] .permission-head').innerText();
assert.match(head, /wants to change a design variant/);
assert.ok(!head.includes('feega_variant'), 'the card shows a sentence, not the tool id');
await page.screenshot({ path: join(SHOTS, 'ask-variant-card.png') });
await page.locator('[data-testid=ai-option]', { hasText: 'Yes' }).click();
console.log('ok');
process.exit(0);
