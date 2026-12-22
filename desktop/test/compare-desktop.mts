process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron, chromium, type Page } from 'playwright';
import { openDesign, skipOnboarding } from '../../npx/test/intro.mjs';

const electronPath: string = createRequire(import.meta.url)('electron');
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const DESKTOP = here('..');
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'compare-shots');
const FIXTURE_MODULES = '/Users/andreabuttarelli/Documents/GitHub/dazero/inspect/test/fixtures/node_modules';
const CDP_PORT = Number(process.env.CDP_PORT ?? 9341);
const STAGE = Number(process.env.STAGE ?? 1);
const IDENTITY = { GIT_AUTHOR_NAME: 'Ana Rossi', GIT_AUTHOR_EMAIL: 'ana@example.com', GIT_COMMITTER_NAME: 'Ana Rossi', GIT_COMMITTER_EMAIL: 'ana@example.com' };
mkdirSync(SHOTS, { recursive: true });

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'cmp-')));
const userData = join(scratch, 'user');
const root = join(scratch, 'site');
const trees = join(scratch, 'trees');
mkdirSync(userData);
mkdirSync(trees);
cpSync(here('../../inspect/test/fixtures/react-prop-controls'), root, { recursive: true });
symlinkSync(FIXTURE_MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.feega\nvite.config.js.timestamp-*\n');
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: { ...process.env, ...IDENTITY }, encoding: 'utf8' }).trim();
const edit = (dir: string, file: string, from: string, to: string) => {
  const path = join(dir, file);
  const text = readFileSync(path, 'utf8');
  assert.ok(text.includes(from), `${file} has ${from}`);
  writeFileSync(path, text.replace(from, to));
};
const treeAt = (name: string, branch: string) => {
  const dir = join(trees, name);
  sh(root, 'worktree', 'add', '-q', '-b', branch, dir);
  symlinkSync(FIXTURE_MODULES, join(dir, 'node_modules'));

  return dir;
};

edit(root, 'src/App.tsx', '<main>', '<main><h1 id="page-title">Our plans</h1>');
edit(root, 'src/App.tsx', '</main>', '<div style={{ height: 900 }} /><p id="bottom">Bottom of the page</p></main>');
sh(root, 'init', '-q', '-b', 'main');
sh(root, 'add', '-A');
sh(root, 'commit', '-q', '-m', 'Add the site');

const wa = treeAt('alpha', 'feature-alpha');
edit(wa, 'src/App.tsx', 'Our plans', 'Our plans, alpha');
edit(wa, 'src/Showcase.tsx', 'Read more', 'Learn more');
sh(wa, 'commit', '-qam', 'Alpha copy');

const wb = treeAt('beta', 'feature-beta');
edit(wb, 'src/App.tsx', 'Our plans', 'Our plans, beta');
edit(wb, 'src/Showcase.tsx', 'Read more', 'See details');
sh(wb, 'commit', '-qam', 'Beta copy');
edit(wb, 'src/App.tsx', 'Everything a small team needs.', 'Uncommitted: everything a team needs.');

const wi = treeAt('idea', 'idea');
edit(wi, 'src/Showcase.tsx', 'Read more', 'Explore');
sh(wi, 'commit', '-qam', 'Idea copy');
sh(root, 'worktree', 'remove', '--force', wi);

const app = await _electron.launch({
  executablePath: electronPath,
  args: [DESKTOP, `--user-data-dir=${userData}`, `--remote-debugging-port=${CDP_PORT}`, root],
  env: { ...process.env, ...IDENTITY, FEEGA_RUNS_DIR: join(scratch, 'r'), FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', PATH: `${dirname(process.execPath)}:${process.env.PATH}` }
});
const pid = app.process().pid;
console.log('electron pid', pid, 'scratch', scratch);

const until = async (what: string, check: () => Promise<boolean>, ms = 90_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) {
      return;
    }
    await new Promise((done) => setTimeout(done, 250));
  }
  throw new Error(`timed out waiting for ${what}`);
};

const shell = await app.firstWindow();
await shell.waitForTimeout(3000);
await shell.evaluate((dir) => (globalThis as unknown as { feega: { openDir: (dir: string) => unknown } }).feega.openDir(dir), root);
await until('the dev server', async () => JSON.stringify(await shell.evaluate(() => (globalThis as unknown as { feega: { state: () => unknown } }).feega.state())).includes('"status":"running"'), 180_000).catch(() => undefined);

let editor: Page | null = null;
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`);
await until('the editor view', async () => {
  const pages = browser.contexts().flatMap((context) => context.pages());
  editor = pages.find((each) => /^http:\/\/127\.0\.0\.1:\d+\/?$/.test(each.url())) ?? null;

  return editor !== null;
}, 180_000);
const page = editor!;
await page.emulateMedia({ colorScheme: 'dark' });

const CARD = '[data-testid=pages-canvas] [data-key^="/::"] iframe';
const shot = async (name: string, settleMs = 700) => {
  const dismiss = page.locator('[data-testid=agent-import-ask-later]');
  (await dismiss.count()) > 0 && (await dismiss.click().catch(() => undefined));
  await page.waitForTimeout(settleMs);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
  console.log('shot', name);
};
const compareFrame = (side: string) => page.frameLocator(`[data-testid=compare] [data-side=${side}] iframe`);
const scrollOf = async (side: string) => compareFrame(side).locator('body').evaluate(() => window.scrollY).catch(() => -1);
const titleOf = async (side: string) => (await compareFrame(side).locator('#page-title').textContent({ timeout: 1000 }).catch(() => null)) ?? '';

const cleanup = async () => {
  await browser.close().catch(() => undefined);
  await app.close().catch(() => undefined);
  rmSync(scratch, { recursive: true, force: true });
};

try {
  await skipOnboarding(page);
  await page.locator('[data-testid=pages-canvas]').waitFor({ timeout: 120_000 });
  await openDesign(page);
  await skipOnboarding(page);
  await until('the page card', async () => ((await page.frameLocator(CARD).first().locator('#page-title').textContent({ timeout: 1000 }).catch(() => null)) ?? '').includes('Our plans'));
  const later = page.locator('[data-testid=agent-import-ask-later]');
  await later.waitFor({ timeout: 8_000 }).then(() => later.click(), () => undefined);

  await page.locator('[data-testid=page-mode-single]').click();
  await page.waitForTimeout(4000);
  const card = page.frameLocator('[data-testid=pages-canvas] iframe').first();
  await card.locator('#page-title').waitFor({ timeout: 30_000 });
  await card.locator('#page-title').click();
  await page.waitForTimeout(800);
  const selectedBefore = await page.locator('[data-testid=right-bar]').innerText();
  await page.mouse.move(900, 500);
  await page.mouse.wheel(0, 700);
  await page.waitForTimeout(600);
  const cardScroll = () => card.locator('body').evaluate(() => window.scrollY);
  assert.ok((await cardScroll()) > 500, 'card scrolled');

  await page.locator('[data-testid=worktree-indicator]').click();
  const rowA = page.locator('[data-testid=switcher-row][data-branch="feature-alpha"]');
  await rowA.waitFor();
  await rowA.hover();
  await shot('1-switcher-compare-button');
  await page.locator('[data-testid=switcher-compare][data-branch="feature-alpha"]').click();
  await page.locator('[data-testid=compare]').waitFor();
  await until('both sides loaded', async () => (await titleOf('base')) === 'Our plans' && (await titleOf('tree')).includes('alpha'));
  await page.waitForTimeout(2500);
  const [sb, st] = [await scrollOf('base'), await scrollOf('tree')];
  console.log('compare scroll', sb, st);
  assert.ok(sb > 400 && st > 400, 'compare opens at the same scroll');
  await shot('2-compare-from-scrolled-page');

  await page.keyboard.press('Escape');
  await page.locator('[data-testid=compare]').waitFor({ state: 'detached' });
  assert.ok((await cardScroll()) > 500, 'scroll kept');
  assert.equal(await page.locator('[data-testid=right-bar]').innerText(), selectedBefore, 'selection kept');
  assert.equal(await page.getByTestId('design-mode').getAttribute('aria-checked'), 'true');

  await page.keyboard.press('Alt+KeyC');
  await page.locator('[data-testid=compare]').waitFor();
  await page.keyboard.press('Alt+KeyC');
  await page.locator('[data-testid=compare]').waitFor({ state: 'detached' });

  const toggle = page.locator('[data-testid=compare-toggle]');
  await toggle.waitFor();
  assert.ok(((await toggle.getAttribute('title')) ?? '').includes('⌥C'));
  await toggle.click();
  await page.locator('[data-testid=compare-menu-row]').first().waitFor();
  assert.equal(await page.locator('[data-testid=compare-menu-row]').count(), 2);
  await shot('3-bar-compare-menu');
  await page.locator('[data-testid=compare-menu-row][data-branch="feature-beta"]').click();
  await page.locator('[data-testid=compare]').waitFor();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  await shot('4-bar-compare-active');
  await toggle.click();
  await page.locator('[data-testid=compare]').waitFor({ state: 'detached' });

  const wide = page.viewportSize() ?? (await page.evaluate(() => ({ width: innerWidth, height: innerHeight })));
  await page.setViewportSize({ width: 760, height: 820 });
  await page.waitForTimeout(800);
  assert.equal(await page.locator('[data-testid=compare-toggle]').count(), 0, 'out of the bar when narrow');
  await page.locator('[data-testid=more-toggle]').click();
  await page.locator('[data-testid=compare-more]').first().waitFor();
  await shot('5-narrow-more-menu');
  await page.keyboard.press('Escape');
  await page.setViewportSize(wide);
  await page.waitForTimeout(800);
  console.log('PASS');
} catch (error) {
  console.error('FAIL', error);
  await page.screenshot({ path: join(SHOTS, 'failure.png') }).catch(() => undefined);
  process.exitCode = 1;
} finally {
  await cleanup();
}
