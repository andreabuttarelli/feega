import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { siblingWorkspace } from './workspace-fixture.mts';

const CLI = fileURLToPath(new URL('../../npx/dist/cli.cjs', import.meta.url));
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/workspace');
const FOLDER = process.env.WORKSPACE_DIR ?? siblingWorkspace();
const TAG = process.env.SHOT_TAG ?? 'flows-siblings';
const START = process.env.START_PROJECT ?? 'landing';
const READY_MS = Number(process.env.READY_MS ?? 120_000);
const PICTURES_MS = Number(process.env.PICTURES_MS ?? 60_000);
mkdirSync(SHOTS, { recursive: true });

const editor = spawn(process.execPath, [CLI, FOLDER, '--open', '--no-open'], { env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
const url = await new Promise<string>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`no editor url:\n${output}`)), READY_MS);
  const read = (chunk: Buffer) => {
    output += String(chunk);
    const found = output.match(/Open Feega → (\S+)/)?.[1];
    if (found) {
      clearTimeout(timer);
      resolve(found);
    }
  };
  editor.stdout.on('data', read);
  editor.stderr.on('data', read);
});
console.log('editor', url, 'folder', FOLDER, 'pid', editor.pid);

const browser = await chromium.launch({ headless: process.env.HEADED !== '1' });
try {
  const page = await browser.newPage({ viewport: { width: 1800, height: 1100 }, deviceScaleFactor: 2 });
  await page.goto(url);
  const dismissSignIn = async () => {
    const later = page.getByRole('button', { name: 'Not now' });
    if (await later.isVisible().catch(() => false)) {
      await later.click();
    }
  };
  await page.locator('[data-testid=project-button]').waitFor({ timeout: READY_MS });
  await page.waitForTimeout(6000);
  await dismissSignIn();

  const current = await page.locator('[data-testid=project-name]').textContent();
  if (!current?.includes(START)) {
    await page.locator('[data-testid=project-button]').click();
    await page.locator(`[data-testid=project-item][data-project="${START}"]`).click();
    await page.waitForTimeout(8000);
    await dismissSignIn();
  }

  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=pages-canvas]').waitFor();
  await page.waitForTimeout(8000);
  for (const index of (process.env.FLOW_INDEXES ?? '').split(',').filter(Boolean).map(Number)) {
    await page.locator('[data-testid=flow-replay]').nth(index).click({ timeout: 300_000 });
    await page.waitForTimeout(PICTURES_MS / 2);
  }
  await page.waitForTimeout(PICTURES_MS / 2);
  await dismissSignIn();
  await page.screenshot({ path: join(SHOTS, `${TAG}.png`) });
  console.log('canvas', (await page.locator('[data-testid=pages-canvas]').innerText()).replace(/\n+/g, ' | ').slice(0, 1200));
} catch (error) {
  await browser.contexts()[0]?.pages()[0]?.screenshot({ path: join(SHOTS, `${TAG}-error.png`) });
  console.log(output.slice(-1500));
  throw error;
} finally {
  await browser.close();
  editor.kill('SIGTERM');
}
