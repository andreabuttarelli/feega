import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const AGENT = process.env.PICKER_AGENT ?? 'claude';
const NAME = process.env.PICKER_SHOT ?? 'picker';
const EXPECT_MORE = process.env.PICKER_MORE;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(APP, undefined, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === `/bin/${AGENT}`, appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page } = panel;

await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(800);
await page.evaluate((provider) => window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider, instructions: 'Cut filler.' }] }, '*'), AGENT);
await panel.pickAt('h1');
await page.waitForTimeout(600);
await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 8_000 });

await page.locator('[data-testid=ai-model-chip]').click();
await page.locator('[data-testid=ai-config-option][data-category=model]').first().waitFor();
const more = page.locator('[data-testid=ai-more-models]');
const shownIds = await page.locator('[data-testid=ai-config-option][data-category=model]').evaluateAll((nodes) => nodes.map((n) => (n as HTMLElement).dataset.value));
console.log('shown', JSON.stringify(shownIds));
await page.screenshot({ path: join(SHOTS, `${NAME}-collapsed.png`) });

if (EXPECT_MORE === 'yes') {
  assert.equal(await more.count(), 1);
  await more.click();
  const all = await page.locator('[data-testid=ai-config-option][data-category=model]').evaluateAll((nodes) => nodes.map((n) => (n as HTMLElement).dataset.value));
  console.log('all', JSON.stringify(all));
  await page.screenshot({ path: join(SHOTS, `${NAME}-expanded.png`) });
} else {
  assert.equal(await more.count(), 0);
}
await panel.close();
process.exit(0);
