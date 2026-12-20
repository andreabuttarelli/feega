import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ProposalState } from '../src/host/proposals/proposal.ts';
import { saveProposal } from '../src/host/proposals/proposal-store.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/data-empty');
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
mkdirSync(SHOTS, { recursive: true });

const root = join(realpathSync(mkdtempSync(join(tmpdir(), 'data-empty-'))), 'site');
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const panel = await openPanel(root, DARK);
const { page } = panel;

try {
  await page.waitForTimeout(SETTLE_MS);
  await page.locator('[data-testid=data-mode]').click();
  await page.locator('[data-testid=data-onboarding]').waitFor();
  await page.screenshot({ path: join(SHOTS, '1-no-views.png') });

  await page.locator('[data-testid=data-empty-agent]').click();
  const draft = await page.locator('[data-testid=ai-input]').inputValue();
  assert.match(draft, /feega_view/, 'the prompt is in the chat box');
  await page.screenshot({ path: join(SHOTS, '2-prompt-in-chat-unsent.png') });

  mkdirSync(join(root, 'content'), { recursive: true });
  writeFileSync(join(root, 'content/team.json'), '[]');
  mkdirSync(join(root, '.feega/views'), { recursive: true });
  writeFileSync(join(root, '.feega/views/team.json'), JSON.stringify({ title: 'Team', source: { kind: 'files', path: 'content/team.json', format: 'json' }, show: { shape: 'table' }, mode: 'read' }));
  await page.keyboard.press('Escape');
  await page.locator('[data-testid=design-mode]').click();
  await page.waitForTimeout(SETTLE_MS);
  await page.locator('[data-testid=data-mode]').click();
  await page.waitForTimeout(SETTLE_MS);
  await page.locator('[data-testid=data-view-item]', { hasText: 'Team' }).click();
  await page.locator('[data-testid=data-empty]').waitFor();
  await page.screenshot({ path: join(SHOTS, '3-view-without-rows.png') });

  await saveProposal(root, {
    id: 'd1',
    agent: 'data',
    project: 'site',
    route: '/',
    line: 'content/prices.json has no view yet',
    variant: '',
    signal: { kind: 'data-health', fingerprint: 'no-view:prices' },
    state: ProposalState.Ready,
    at: new Date().toISOString(),
    data: { finding: 'no-view', view: 'prices', files: [{ path: '.feega/views/prices.json', content: '{}\n' }] }
  });
  await page.waitForTimeout(SETTLE_MS);
  await page.locator('[data-testid=rail-swipe]').click();
  await page.locator('[data-testid=swipe-overlay]').waitFor();
  await page.waitForTimeout(3500);
  await page.screenshot({ path: join(SHOTS, '4-data-agent-swipe-card.png') });
} finally {
  await panel.close();
}
process.exit(0);
