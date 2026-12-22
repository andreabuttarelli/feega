import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { PAGE_SHARE_CSP } from '../../src/lib/server/page-shares/page-shares.ts';
import type { PageShareApi } from '../src/host/data/page-share.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/data-pages');
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
mkdirSync(SHOTS, { recursive: true });

const root = join(realpathSync(mkdtempSync(join(tmpdir(), 'data-pages-'))), 'site');
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
mkdirSync(join(root, 'data'), { recursive: true });
mkdirSync(join(root, '.feega/views'), { recursive: true });

writeFileSync(join(root, 'data/mrr.csv'), 'month,mrr,customers\n2026-08,4200,31\n2026-09,5100,38\n2026-10,6300,44\n2026-11,7400,52\n2026-12,9100,61\n');
writeFileSync(
  join(root, '.feega/views/q4-report.json'),
  JSON.stringify({
    kind: 'page',
    title: 'Q4 report',
    description: 'Revenue and customers, from data/mrr.csv',
    blocks: [
      { kind: 'markdown', text: '# Q4 in short\n\nRevenue more than doubled since August. The growth came from **annual plans**, not from new seats.\n\n> Churn stayed under 2 percent all quarter. Watch December: three annual renewals are due.\n\n- Ship the pricing page\n- Move the invoices to the new provider\n- [Read the plan](https://feega.app/docs)\n\n---' },
      { kind: 'metric', title: 'MRR', span: 4, source: { kind: 'file', path: 'data/mrr.csv', format: 'csv' }, agg: 'sum', field: 'mrr' },
      { kind: 'metric', title: 'Customers', span: 4, source: { kind: 'file', path: 'data/mrr.csv', format: 'csv' }, agg: 'max', field: 'customers' },
      { kind: 'chart', title: 'MRR by month', source: { kind: 'file', path: 'data/mrr.csv', format: 'csv' }, chart: 'bar', x: 'month', y: 'mrr' },
      { kind: 'table', title: 'Month by month', source: { kind: 'file', path: 'data/mrr.csv', format: 'csv' } }
    ]
  })
);

const sent: { title: string; html: string }[] = [];
const api: PageShareApi = {
  publish: async (input) => (sent.push(input), { id: 'share-1', url: 'https://oh.feega.app/v/Kq3vJ0m8Zr2uYtB1xN5aHc7LwE9sPdFgR4iTbVnMoUk' }),
  revoke: async () => undefined
};

const panel = await openPanel(root, DARK, undefined, undefined, { pageShares: api });
const { page } = panel;

try {
  await page.waitForTimeout(SETTLE_MS);
  const skip = page.getByRole('button', { name: /skip|close|not now|dismiss/i });
  (await skip.count()) && (await skip.first().click().catch(() => undefined));
  await page.locator('[data-testid=data-mode]').click();
  await page.locator('[data-testid=data-view-item]', { hasText: 'Q4 report' }).click();
  await page.locator('[data-testid=dashboard-view][data-page=true]').waitFor();
  assert.equal(await page.locator('[data-testid=data-view-page]').count(), 1);
  await page.locator('[data-testid=block-chart]').waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(SHOTS, '1-page-in-editor.png') });

  await page.locator('[data-testid=page-share]').click();
  await page.waitForTimeout(1500);
  await page.locator('[data-testid=page-link]').waitFor();
  assert.equal(sent.length, 1);
  await page.screenshot({ path: join(SHOTS, '2-page-shared-bar.png') });

  const server = createServer((_request, response) => response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': PAGE_SHARE_CSP }).end(sent[0].html));
  await new Promise<void>((done) => server.listen(0, done));
  const port = (server.address() as { port: number }).port;
  const browser = await chromium.launch();
  try {
    const shared = await browser.newPage({ viewport: { width: 1100, height: 1500 } });
    const violations: string[] = [];
    shared.on('console', (message) => message.text().includes('Content Security Policy') && violations.push(message.text()));
    await shared.goto(`http://127.0.0.1:${port}/`);
    await shared.waitForTimeout(500);
    assert.equal(await shared.locator('button, form, input, script').count(), 0, 'the shared page has no controls');
    assert.ok(await shared.getByText('Q4 in short').count(), 'the text is there');
    await shared.screenshot({ path: join(SHOTS, '3-shared-view.png'), fullPage: true });
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await phone.goto(`http://127.0.0.1:${port}/`);
    await phone.waitForTimeout(500);
    await phone.screenshot({ path: join(SHOTS, '4-shared-view-phone.png'), fullPage: true });
    console.log('csp violations:', violations.length, `snapshot bytes: ${sent[0].html.length}`);
  } finally {
    await browser.close();
    server.close();
  }
} finally {
  await panel.close();
}
process.exit(0);
