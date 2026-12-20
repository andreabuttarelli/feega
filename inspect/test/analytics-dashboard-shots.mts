import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cohortsCsv, eventsCsv } from './fixtures/analytics/sample.ts';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const REPO = fileURLToPath(new URL('../..', import.meta.url));
const LANDING = join(REPO, 'landing');
const DATA = join(LANDING, 'sample-data');
const VIEW = join(LANDING, '.feega/views/growth.json');
const SAMPLE = fileURLToPath(new URL('./fixtures/analytics/dashboard.json', import.meta.url));

mkdirSync(DATA, { recursive: true });
writeFileSync(join(DATA, 'events.csv'), `${eventsCsv(Date.now())}\n`);
writeFileSync(join(DATA, 'cohorts.csv'), `${cohortsCsv()}\n`);
copyFileSync(SAMPLE, VIEW);

process.env.DATA_FENCE = REPO;
const panel = await openPanel(LANDING, process.env.LIGHT ? LIGHT : DARK);
const { page } = panel;

try {
  await page.setViewportSize({ width: 1440, height: 2300 });
  await page.waitForTimeout(2500);

  await page.getByText('skip', { exact: true }).click({ timeout: 3000 }).catch(() => undefined);
  await page.locator('[data-testid=data-mode]').click();
  await page.locator('[data-testid=data-view-item]', { hasText: 'Growth' }).click();
  await page.locator('[data-testid=dashboard-view]').waitFor();
  await page.locator('[data-testid=compare-toggle]').click();
  await page.waitForTimeout(1200);

  assert.equal(await page.locator('[data-testid=dashboard-controls]').count(), 1, 'shared controls');
  assert.equal(await page.locator('[data-testid=block-metric]').count(), 4);
  assert.equal(await page.locator('[data-testid=block-funnel]').count(), 1);
  assert.equal(await page.locator('[data-testid=block-cohort]').count(), 1);
  assert.equal(await page.locator('[data-testid=block-error]').count(), 0, 'no block failed');
  assert.equal(await page.locator('[data-testid=dashboard-section]').count(), 4);

  await page.locator('[data-testid=filter-channel]').selectOption('search');
  await page.waitForTimeout(800);
  assert.equal(await page.locator('[data-testid=block-error]').count(), 0, 'filter keeps every block');

  await page.locator('[data-testid=filter-channel]').selectOption('');
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(SHOTS, `analytics-dashboard-${process.env.LIGHT ? 'light' : 'dark'}.png`) });
} finally {
  await panel.close();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(VIEW, { force: true });
}
process.exit(0);
