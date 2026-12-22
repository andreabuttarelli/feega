import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const GAP_MS = 25;
const SAMPLE_MS = 40;
const MIN_STEPS = 8;
const TURN_TIMEOUT_MS = 30_000;
mkdirSync(SHOTS, { recursive: true });

const MOMENTS: { name: string; reached: (text: string) => boolean }[] = [
  { name: '1-first-words', reached: (text) => text.length > 20 },
  { name: '2-code-block-growing', reached: (text) => text.includes('padding: 32px') && !text.includes('Free') },
  { name: '3-table-growing', reached: (text) => text.includes('Free') && !text.includes('scale.') }
];

const panel = await openPanel(APP, undefined, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page } = panel;
const input = page.locator('[data-testid=ai-input]');

await page.setViewportSize({ width: 900, height: 900 });
await page.waitForTimeout(800);
await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'opencode', instructions: 'Cut filler.' }] }, '*'));
await panel.pickAt('h1');
await page.waitForTimeout(600);
await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });

await input.fill(`stream ${GAP_MS}`);
await input.press('Enter');

const lengths = new Set<number>();
const taken = new Set<string>();
const deadline = Date.now() + TURN_TIMEOUT_MS;
let text = '';

while (Date.now() < deadline && !text.includes('32px scale.')) {
  text = await page.locator('.agent').last().innerText({ timeout: 500 }).catch(() => '');
  lengths.add(text.length);
  for (const moment of MOMENTS.filter((m) => !taken.has(m.name) && m.reached(text))) {
    taken.add(moment.name);
    await page.screenshot({ path: join(SHOTS, `${moment.name}.png`) });
  }
  await page.waitForTimeout(SAMPLE_MS);
}

assert.ok(lengths.size >= MIN_STEPS, `the reply grows in many steps, saw ${lengths.size}`);
assert.equal(taken.size, MOMENTS.length, `shots taken: ${[...taken].join(', ')}`);
await page.waitForTimeout(400);
await page.screenshot({ path: join(SHOTS, '4-finished.png') });

await panel.close();
process.exit(0);
