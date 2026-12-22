import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const SHOTS = process.env.SHOTS_DIR!;
const WIDTHS = [1440, 1024];
const HEIGHT = 900;
const PORT = 5188;
const LOSS = 'Stopping now loses 3 files changed since the last save.';

const server = await createServer({ configFile: new URL('./stop-anyway/vite.config.mts', import.meta.url).pathname, server: { port: PORT } });
await server.listen();
const browser = await chromium.launch();

for (const width of WIDTHS) {
  const page = await browser.newPage({ viewport: { width, height: HEIGHT }, deviceScaleFactor: 2, colorScheme: 'dark' });
  await page.route('**/api/v1/projects/*/env*', (route) => route.fulfill({ json: { vars: [{ key: 'DATABASE_URL', updatedAt: '2026-12-22T10:00:00Z' }] } }));
  await page.route('**/api/cloud/sandbox/status*', (route) => route.fulfill({ json: { state: 'running' } }));
  await page.route('**/api/cloud/sandbox/stop', (route) => route.fulfill({ status: 409, json: { error: 'unsaved_changes', files: 3, message: LOSS } }));
  await page.goto(`http://localhost:${PORT}/`);
  await page.getByTestId('env-vars').waitFor();
  await page.locator('input').first().fill('API_KEY');
  await page.locator('input').nth(1).fill('abc');
  await page.locator('input').nth(1).press('Enter');
  await page.getByTestId('env-restart').click();
  await page.getByTestId('env-loss').waitFor();
  assert.equal(await page.getByTestId('env-loss').innerText(), LOSS);
  await page.getByTestId('env-stop-anyway').waitFor();
  await page.screenshot({ path: join(SHOTS, `dark-${width}-stop-anyway.png`) });
  await page.close();
}

await browser.close();
await server.close();
