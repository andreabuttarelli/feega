import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const REPO = fileURLToPath(new URL('../..', import.meta.url));
const LANDING = join(REPO, 'landing');
const VIEW = join(LANDING, '.feega/views/revenue.json');
const LOG = join(LANDING, '.feega/views/revenue.log.jsonl');
const SAMPLE = fileURLToPath(new URL('./fixtures/real-data/revenue.json', import.meta.url));
const tag = process.env.LIGHT ? 'light' : 'dark';

mkdirSync(join(LANDING, '.feega/views'), { recursive: true });
copyFileSync(SAMPLE, VIEW);

process.env.DATA_FENCE = REPO;
const panel = await openPanel(LANDING, process.env.LIGHT ? LIGHT : DARK);
const { page } = panel;
const q = (id: string) => page.locator(`[data-testid=${id}]`);

try {
  await page.setViewportSize({ width: 1440, height: 1500 });
  await page.waitForTimeout(2500);

  await page.getByText('skip', { exact: true }).click({ timeout: 3000 }).catch(() => undefined);
  await q('data-mode').click();
  await page.locator('[data-testid=data-view-item]', { hasText: 'Revenue' }).click();
  await q('dashboard-view').waitFor();
  await page.waitForTimeout(1200);

  assert.equal(await q('block-error').count(), 0, 'every block read its fake source');
  assert.equal(await q('block-metric').count(), 2);
  assert.ok((await q('row-action').count()) > 0, 'a Refund button on each row');
  await page.screenshot({ path: join(SHOTS, `real-data-${tag}.png`) });

  await q('row-action').first().click();
  await q('action-dialog').waitFor();
  assert.equal(await q('action-target').textContent(), 'Composio tool STRIPE_CREATE_REFUND');
  assert.equal(await q('action-confirm').count(), 0, 'cannot run while actions are off');
  await page.screenshot({ path: join(SHOTS, `real-data-confirm-off-${tag}.png`) });

  await q('action-enable').click();
  await q('action-confirm').waitFor();
  await page.screenshot({ path: join(SHOTS, `real-data-confirm-on-${tag}.png`) });

  await q('action-confirm').click();
  await q('action-note').waitFor();
  await page.waitForTimeout(800);
  assert.match((await q('action-note').textContent()) ?? '', /Done/);
  assert.ok((await page.locator('td', { hasText: 'refunded' }).count()) > 0, 'the table shows the refund');
  await page.screenshot({ path: join(SHOTS, `real-data-done-${tag}.png`) });

  assert.match(readFileSync(LOG, 'utf8'), /STRIPE_CREATE_REFUND/);
} finally {
  await panel.close();
  rmSync(VIEW, { force: true });
  rmSync(LOG, { force: true });
}
process.exit(0);
