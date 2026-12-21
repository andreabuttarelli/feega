import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 800;
const ANIMATION_MS = 500;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'worktree-shots-'));
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
git('init', '-q', '-b', 'main');
git('config', 'user.name', 'Shots');
git('config', 'user.email', 'shots@example.com');
execFileSync('sh', ['-c', 'printf "node_modules\\n" > .gitignore'], { cwd: root });
git('add', '-A');
git('commit', '-q', '-m', 'Site');

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.waitForTimeout(SETTLE_MS);

const shot = async (name: string) => {
  await page.waitForTimeout(ANIMATION_MS);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

const rail = page.locator('[data-testid=rail-branches]');
const sheet = page.locator('[data-testid=worktree-panel]');
const indicator = page.locator('[data-testid=worktree-indicator]');

await rail.waitFor();
await shot('1-closed-rail-icon');

await rail.click();
await sheet.waitFor();
await shot('2-panel-open');

await page.locator('[data-branch="feat/devhub"]').click();
await shot('3-branch-expanded');
assert.equal(await indicator.textContent(), 'feat/devhub');

await page.locator('[data-testid=worktree-close]').click();
await sheet.waitFor({ state: 'detached' });
await shot('4-topbar-indicator');

await indicator.click();
await sheet.waitFor();
await shot('5-opened-from-topbar');

await page.locator('[data-testid=worktree-close]').click();
await page.locator('[data-testid=flows-mode]').click();
await indicator.waitFor();
await shot('6-flows-mode-pill');

await panel.close?.();
process.exit(0);
