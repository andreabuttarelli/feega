import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const log = (m: string) => console.log(`${(Date.now() - t0) / 1000}s ${m}`);
const t0 = Date.now();

const panel = await openPanel(APP);
const { page } = panel;
log('panel open');
page.on('console', (m) => m.type() === 'error' && log(`console error ${m.text().slice(0, 200)}`));
await page.locator('[data-testid="layers-tab"]').click();
await page.locator('[data-testid="page-row"]').first().waitFor({ timeout: 60_000 });
log(`rows ${await page.locator('[data-testid="page-row"]').count()}`);
await page.locator('[data-testid=flows-mode]').click();
for (let i = 0; i < 12; i++) {
  await page.waitForTimeout(5000);
  const s = await page.evaluate(() => ({ cards: document.querySelectorAll('[data-testid="canvas-frame"]').length, iframes: document.querySelectorAll('[data-testid="canvas-frame"] iframe').length, ready: document.querySelectorAll('iframe[data-ready=true]').length, snaps: document.querySelectorAll('[data-snap=true]').length }));
  log(JSON.stringify(s));
}
await page.screenshot({ path: join(SHOTS, 'diag-heavy.png') });
process.exit(0);
