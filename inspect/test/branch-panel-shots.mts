import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gitBranches } from '../src/host/branches/git-branches.ts';
import { nodeGit } from '../src/host/node-git.ts';
import { ToView } from '../src/messages.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 800;
const IDENTITY = { GIT_AUTHOR_NAME: 'Ana Rossi', GIT_AUTHOR_EMAIL: 'ana@example.com', GIT_COMMITTER_NAME: 'Ana Rossi', GIT_COMMITTER_EMAIL: 'ana@example.com' };
const ENV = { ...process.env, ...IDENTITY };
const PAGE = 'src/routes/+page.svelte';
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'branch-shots-'));
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, env: ENV, encoding: 'utf8' });
git('init', '-q', '-b', 'main');
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n.feega\nvite.config.js.timestamp-*\n');
git('add', '-A');
git('commit', '-q', '-m', 'Add the site');
git('commit', '-q', '--allow-empty', '-m', 'Tighten hero spacing');
git('switch', '-q', '-c', 'feat/pricing-table');
git('commit', '-q', '--allow-empty', '-m', 'Add pricing table');
git('switch', '-q', '-c', 'fix/nav-focus');
git('commit', '-q', '--allow-empty', '-m', 'Fix nav focus ring');
git('switch', '-q', 'main');
git('commit', '-q', '--allow-empty', '-m', 'Update footer links');
git('worktree', 'add', '-q', `${root}-pricing`, 'feat/pricing-table');

const branches = gitBranches({ run: nodeGit(root, ENV), open: async () => undefined });
const panel = await openPanel(root, DARK);
const { page } = panel;
await page.waitForTimeout(SETTLE_MS);

const feed = async () => panel.reply({ kind: ToView.GitBranches, view: await branches.view() });
const shot = async (name: string) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

const button = page.locator('[data-testid=branch-button]');
const popover = page.locator('[data-testid=branch-popover]');

await feed();
await page.locator('[data-testid=feega-menu]').click();
await page.locator('[data-testid=menu-branch]').click();
await button.waitFor();
assert.equal(await page.locator('[data-testid=branch-name]').textContent(), 'main');
await page.screenshot({ path: join(SHOTS, '1-changes-tab.png') });

await button.click();
await popover.waitFor();
await feed();
assert.equal(await page.locator('[data-testid=branch-item]').count(), 3);
assert.equal(await page.locator('[data-testid=worktree-item]').count(), 2);
await shot('2-popover-open');

await page.locator('[data-testid=branch-search]').fill('nav');
await shot('3-search-filter');
await page.locator('[data-testid=branch-search]').fill('');
await page.keyboard.press('Escape');

writeFileSync(join(root, PAGE), `${'<!-- edited -->\n'}${execFileSync('cat', [join(root, PAGE)], { encoding: 'utf8' })}`);
const refused = await branches.switchBranch('feat/pricing-table');
assert.equal(refused.outcome, 'dirty');
await panel.reply({ kind: ToView.GitBranchResult, outcome: refused.outcome, text: refused.text });
await feed();
await button.click();
await popover.waitFor();
await panel.reply({ kind: ToView.GitBranchResult, outcome: refused.outcome, text: refused.text });
await page.locator('[data-testid=branch-refused]').waitFor();
assert.equal(git('branch', '--show-current').trim(), 'main');
await shot('4-dirty-refusal');

await page.keyboard.press('Escape');
git('checkout', '--', '.');
const detached = await branches.checkoutCommit((await branches.view()).commits[1].sha);
assert.equal(detached.outcome, 'done');
await feed();
await button.click();
await popover.waitFor();
await shot('5-detached-head');
await panel.close();
process.exit(0);
