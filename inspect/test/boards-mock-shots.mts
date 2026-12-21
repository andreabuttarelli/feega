import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_AGENTS } from '../src/agents/agent-def.ts';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { ToView } from '../src/messages.ts';
import { DARK, openPanel } from './harness.mts';

const AGENTS = DEFAULT_AGENTS.map((def) => ({ ...def, provider: 'opencode' }));
const SHOTS = process.env.SHOTS_DIR!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 1500;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'boards-mock-'));
cpSync(fileURLToPath(new URL('./fixtures/markdown-posts', import.meta.url)), root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
mkdirSync(join(root, 'sample-data'), { recursive: true });
mkdirSync(join(root, '.feega/views'), { recursive: true });
const visits = ['day,visits,signups', ...Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')},${120 + ((i * 37) % 90) + i * 6},${8 + ((i * 5) % 9)}`)].join('\n');
writeFileSync(join(root, 'sample-data/visits.csv'), `${visits}\n`);
writeFileSync(
  join(root, '.feega/views/launch.json'),
  JSON.stringify({ title: 'Launch week', description: 'Visits and signups', blocks: [{ kind: 'chart', title: 'Visits per day', source: { kind: 'file', path: 'sample-data/visits.csv', format: 'csv' }, x: 'day', y: 'visits', chart: 'bar' }] })
);
process.env.DATA_FENCE = root;

const panel = await openPanel(root, DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
  agents: async () => AGENTS,
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page } = panel;
await page.setViewportSize({ width: 1600, height: 1000 });
await page.evaluate((m) => window.postMessage(m, '*'), { kind: ToView.AgentDefs, agents: AGENTS });
const shot = async (name: string) => {
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const board = page.frameLocator('[data-testid=board-page]');

await page.waitForTimeout(2500);
await page.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=boards-list]').waitFor();
await page.waitForTimeout(SETTLE_MS);
await shot('1-flows-board-list');

await page.locator('[data-testid=board-row][data-board=pricing-redesign]').click();
await page.locator('[data-testid=board-page]').waitFor();
await page.waitForTimeout(SETTLE_MS);
await shot('2-board-mixed-items');

await page.locator('[data-testid=board-enter]').click();
await board.locator('[data-id=cta-note] h2').click();
await page.waitForTimeout(800);
await shot('3-board-selection-properties');

await board.locator('[data-id=cta-note] p').dblclick();
await page.keyboard.type('The label says Submit. Rename it to Start free trial.');
await page.waitForTimeout(500);
await shot('4-board-text-editing');
await page.keyboard.press('Escape');

await page.locator('[data-testid=board-item-row][data-item=promo]').click();
await page.waitForTimeout(SETTLE_MS);
await shot('4b-left-bar-item-focus');
await page.locator('[data-testid=board-map]').click();
await page.waitForTimeout(800);
await page.locator('[data-testid=rail-agent]').first().click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });
await page.getByText('skip', { exact: true }).click({ timeout: 2_000 }).catch(() => undefined);
await page.locator('[data-testid=ai-input]').fill('links');
await page.locator('[data-testid=ai-send]').click();
await page.locator('.link-chip').first().waitFor({ timeout: 10_000 });
await shot('5-chat-with-link-chips');

await page.locator('.link-chip[data-kind=table]').click();
await page.locator('[data-testid=data-bar]').waitFor({ timeout: 10_000 });
await shot('6-click-table-chip-data');

await page.locator('[data-testid=rail-agent]').first().click();
await page.locator('.link-chip[data-kind=element]').click();
await page.locator('[data-testid=board-page]').waitFor({ timeout: 10_000 });
await page.waitForTimeout(SETTLE_MS);
await shot('7-click-element-chip-board-frame');

await panel.close();
process.exit(0);
