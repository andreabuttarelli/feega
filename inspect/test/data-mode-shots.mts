import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const REPO = fileURLToPath(new URL('../..', import.meta.url));
const LANDING = join(REPO, 'landing');
const DATA = join(LANDING, 'sample-data');
const VIEW = join(LANDING, '.feega/views/launch.json');
const NAV = join(LANDING, '.feega/nav.json');

const visits = ['day,visits,signups', ...Array.from({ length: 14 }, (_, i) => `${new Date(Date.now() - (13 - i) * 86_400_000).toISOString().slice(0, 10)},${120 + ((i * 37) % 90) + i * 6},${8 + ((i * 5) % 9)}`)].join('\n');

const view = {
  title: 'Launch week',
  description: 'Visits and signups since the landing went live',
  blocks: [
    { kind: 'metric', title: 'Visits, last 7 days', source: { kind: 'file', path: 'sample-data/visits.csv', format: 'csv' }, agg: 'sum', field: 'visits', by: 'day', days: 7 },
    { kind: 'metric', title: 'Signups, last 7 days', source: { kind: 'file', path: 'sample-data/visits.csv', format: 'csv' }, agg: 'sum', field: 'signups', by: 'day', days: 7 },
    { kind: 'metric', title: 'Days tracked', source: { kind: 'file', path: 'sample-data/visits.csv', format: 'csv' }, agg: 'count' },
    { kind: 'chart', title: 'Visits per day', source: { kind: 'file', path: 'sample-data/visits.csv', format: 'csv' }, x: 'day', y: 'visits', chart: 'bar' },
    { kind: 'table', title: 'Latest days', source: { kind: 'file', path: 'sample-data/visits.csv', format: 'csv' }, columns: ['day', 'visits', 'signups'], sort: 'day desc', limit: 4 },
    { kind: 'markdown', title: 'Notes', text: '**Ship the changelog on Friday.** Signups follow the Monday post.' }
  ]
};

mkdirSync(DATA, { recursive: true });
writeFileSync(join(DATA, 'visits.csv'), `${visits}\n`);
writeFileSync(VIEW, JSON.stringify(view, null, 2));
writeFileSync(NAV, JSON.stringify({ pins: [{ target: { kind: 'view', id: 'launch' }, label: 'Launch week', icon: 'chart' }, { target: { kind: 'view', id: 'changelog' }, label: 'Changelog', icon: 'star' }], views: ['launch'] }));

process.env.DATA_FENCE = REPO;
const panel = await openPanel(LANDING, process.env.LIGHT ? LIGHT : DARK);
const { page } = panel;

try {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(2500);

  await page.getByText('skip', { exact: true }).click({ timeout: 3000 }).catch(() => undefined);
  assert.equal(await page.locator('[data-testid=rail-pins] button').count() >= 1, true, 'pinned entry in the rail');
  await page.locator('[data-testid=pin-view-launch]').click();
  await page.locator('[data-testid=dashboard-view]').waitFor();
  await page.waitForTimeout(800);

  assert.equal(await page.locator('[data-testid=data-bar]').count(), 1, 'tables and views on the left');
  assert.equal(await page.locator('.view:visible').count(), 0, 'no page preview');
  assert.equal(await page.locator('[data-testid=collections-bar]').count(), 0, 'no pages list');
  assert.equal(await page.locator('[data-testid=block-metric]').count(), 3);
  assert.equal(await page.locator('[data-testid=block-chart]').count(), 1);
  assert.match((await page.locator('[data-testid=data-view-item]').first().textContent()) ?? '', /Launch week/);

  await page.screenshot({ path: join(SHOTS, `data-mode-${process.env.LIGHT ? 'light' : 'dark'}.png`) });
} finally {
  await panel.close();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(VIEW, { force: true });
  rmSync(NAV, { force: true });
}
process.exit(0);
