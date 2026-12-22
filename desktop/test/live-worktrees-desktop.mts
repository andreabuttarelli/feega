process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron, chromium, type Page } from 'playwright';
import { openDesign, skipOnboarding } from '../../npx/test/intro.mjs';
import { isEditorUrl } from './editor-url.ts';

const electronPath: string = createRequire(import.meta.url)('electron');
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const DESKTOP = here('..');
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'live-worktrees-desktop-shots');
const FIXTURE_MODULES = '/Users/andreabuttarelli/Documents/GitHub/dazero/inspect/test/fixtures/node_modules';
const CDP_PORT = Number(process.env.CDP_PORT ?? 9333);
const EDIT = 'Edited by Feega Claude';
const IDENTITY = { GIT_AUTHOR_NAME: 'Ana Rossi', GIT_AUTHOR_EMAIL: 'ana@example.com', GIT_COMMITTER_NAME: 'Ana Rossi', GIT_COMMITTER_EMAIL: 'ana@example.com' };
mkdirSync(SHOTS, { recursive: true });

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'lw-desk-')));
const userData = join(scratch, 'user');
const root = join(scratch, 'site');
mkdirSync(userData);
cpSync(here('../../inspect/test/fixtures/vite-vanilla'), root, { recursive: true });
symlinkSync(FIXTURE_MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n.feega\nvite.config.js.timestamp-*\n');
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: { ...process.env, ...IDENTITY }, encoding: 'utf8' }).trim();
sh(root, 'init', '-q', '-b', 'main');
sh(root, 'add', '-A');
sh(root, 'commit', '-q', '-m', 'Add the site');

const app = await _electron.launch({
  executablePath: electronPath,
  args: [DESKTOP, `--user-data-dir=${userData}`, `--remote-debugging-port=${CDP_PORT}`, root],
  env: { ...process.env, ...IDENTITY, FEEGA_RUNS_DIR: join(scratch, 'runs'), FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', PATH: `${dirname(process.execPath)}:${process.env.PATH}` }
});
console.log('electron pid', app.process().pid);

const until = async (what: string, check: () => Promise<boolean>, ms = 90_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) {
      return;
    }
    await new Promise((done) => setTimeout(done, 200));
  }
  throw new Error(`timed out waiting for ${what}`);
};

const shell = await app.firstWindow();
await shell.waitForTimeout(3000);
await shell.evaluate((dir) => (globalThis as unknown as { feega: { openDir: (dir: string) => unknown } }).feega.openDir(dir), root);

await until('the dev server', async () => JSON.stringify(await shell.evaluate(() => (globalThis as unknown as { feega: { state: () => unknown } }).feega.state())).includes('"status":"running"'), 180_000).catch(() => undefined);
console.log('STATE', JSON.stringify(await shell.evaluate(() => (globalThis as unknown as { feega: { state: () => unknown } }).feega.state())).slice(0, 600));

let editor: Page | null = null;
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`);
await until('the editor view', async () => {
  const pages = browser.contexts().flatMap((context) => context.pages());
  editor = pages.find((each) => isEditorUrl(each.url())) ?? null;


  return editor !== null;
}, 180_000);
const page = editor!;
await page.emulateMedia({ colorScheme: 'dark' });
console.log('editor view', page.url());

const CARD = '[data-testid=pages-canvas] [data-key^="/::"] iframe';
const frameText = (selector: string) => page.frameLocator(CARD).first().locator(selector).first().textContent({ timeout: 1000 }).catch(() => null);
const shot = async (name: string, settleMs = 600) => {
  const dismiss = page.locator('[data-testid=agent-import-ask-later]');
  (await dismiss.count()) > 0 && (await dismiss.click().catch(() => undefined));
  await page.waitForTimeout(settleMs);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

try {
  await skipOnboarding(page);
  await page.locator('[data-testid=pages-canvas]').waitFor({ timeout: 120_000 });
  await openDesign(page);
  await skipOnboarding(page);
  await until('the home page in the canvas', async () => ((await frameText('h1')) ?? '').includes('Plan your launch'));
  await shot('d1-panel-start');

  const later = page.locator('[data-testid=agent-import-ask-later]');
  await later.waitFor({ timeout: 15_000 }).then(() => later.click(), () => undefined);
  await page.locator('[data-testid=rail-branches]').click();
  await page.locator('[data-testid=worktree-new]').click();
  await page.locator('[data-testid=worktree-task-input]').fill(`In index.html change the text of the first <p> to exactly: ${EDIT}. Touch nothing else.`);
  await shot('d2-new-task');
  await page.locator('[data-testid=worktree-task-start]').click();
  await until('the agent worktree', async () => (await page.locator('[data-testid=worktree-branch][data-branch^="feega/agent-"]').count()) >= 1, 120_000);
  const branch = (await page.locator('[data-testid=worktree-branch][data-branch^="feega/agent-"]').first().getAttribute('data-branch'))!;
  console.log('worktree', branch);
  await shot('d3-task-started');
  await page.locator('[data-testid=worktree-scrim]').click();
  assert.equal(await page.getByTestId('design-mode').getAttribute('aria-checked'), 'true', 'starting a task keeps Design');

  await page.locator('[data-testid=worktree-indicator]').click();
  await page.locator(`[data-testid=switcher-row][data-branch="${branch}"]`).waitFor();
  await shot('d4-switcher');
  await page.locator(`[data-testid=switcher-row][data-branch="${branch}"]`).click();
  await until('the canvas shows the worktree', async () => (await page.locator('[data-testid=worktree-indicator]').textContent())?.includes(branch) === true, 60_000);

  let flashed = false;
  let flashShot = false;
  await until('the real Claude edit on the canvas card', async () => {
    flashed ||= (await page.locator('[data-testid=pages-canvas] [data-testid=agent-flash]').count()) > 0;
    if (flashed && !flashShot) {
      flashShot = true;
      await page.screenshot({ path: join(SHOTS, 'd5-flash.png') });
    }

    return ((await frameText('p')) ?? '').includes(EDIT);
  }, 240_000);
  console.log('edit visible on the canvas, flash seen:', flashed);
  await shot('d6-edit-landed');

  await page.locator('[data-testid=rail-branches]').click();
  await page.locator(`[data-testid=worktree-compare][data-branch="${branch}"]`).click();
  await page.locator('[data-testid=compare-frame]').nth(1).waitFor({ timeout: 120_000 });
  await page.waitForTimeout(4000);
  await page.locator('[data-testid=compare-diff]').click();
  await page.locator('[data-testid=compare-stat]').waitFor({ timeout: 120_000 });
  await shot('d7-compare-diff');
  await page.locator('[data-testid=compare-diff]').click();
  await page.locator('[data-testid=compare-discard]').click();
  await page.locator('[data-testid=confirm-discard]').click();
  await page.locator('[data-testid=confirm-discard-force]').click({ timeout: 20_000 });
  await page.waitForFunction(() => !document.querySelector('[data-testid=compare]'), null, { timeout: 60_000 });
  console.log('after discard:\n' + sh(root, 'worktree', 'list'));
  await shot('d8-after-discard');
  console.log('RESULT ok');
} catch (error) {
  await page.screenshot({ path: join(SHOTS, 'failure.png') }).catch(() => undefined);
  console.log('BODY', (await page.evaluate(() => document.body.innerText).catch(() => '')).replace(/\s+/g, ' ').slice(0, 1200));
  console.log('NOTE', await page.locator('[data-testid=worktree-note]').textContent().catch(() => null));
  throw error;
} finally {
  await browser.close().catch(() => undefined);
  await app.close().catch(() => undefined);
}
process.exit(0);
