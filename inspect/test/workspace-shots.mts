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
const TAG = process.env.SHOT_TAG ?? 'siblings';
const READY_MS = Number(process.env.READY_MS ?? 120_000);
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
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
  await page.goto(url);
  const dismissSignIn = async () => {
    const later = page.getByRole('button', { name: 'Not now' });
    if (await later.isVisible().catch(() => false)) {
      await later.click();
    }
  };
  await page.locator('[data-testid=project-button]').waitFor({ timeout: READY_MS }).catch(async (error) => {
    await page.screenshot({ path: join(SHOTS, `${TAG}-debug.png`) });
    console.log(output.slice(-2000));
    throw error;
  });
  await page.waitForTimeout(6000);
  await dismissSignIn();
  await page.screenshot({ path: join(SHOTS, `${TAG}-1-first-project.png`) });

  await page.locator('[data-testid=project-button]').click();
  await page.locator('[data-testid=project-popover]').waitFor();
  await page.screenshot({ path: join(SHOTS, `${TAG}-2-switcher-open.png`) });

  const rows = await page.locator('[data-testid=project-item]').evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.project));
  console.log('projects', rows.join(', '));
  await page.locator('[data-testid=project-item]:not([disabled])').first().click();
  await page.waitForTimeout(15_000);
  await dismissSignIn();
  await page.screenshot({ path: join(SHOTS, `${TAG}-3-second-project.png`) });
  console.log('current', await page.locator('[data-testid=project-name]').textContent());
} finally {
  await browser.close();
  editor.kill('SIGTERM');
}
