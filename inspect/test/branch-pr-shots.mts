import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gitBranches } from '../src/host/branches/git-branches.ts';
import { pullRequests } from '../src/host/branches/pull-request.ts';
import { nodeGit } from '../src/host/node-git.ts';
import { BranchOutcome, PullDraft, PullPush, ToView } from '../src/messages.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 800;
const PR_URL = 'https://github.com/acme/shop/pull/12';
const IDENTITY = { GIT_AUTHOR_NAME: 'Ana Rossi', GIT_AUTHOR_EMAIL: 'ana@example.com', GIT_COMMITTER_NAME: 'Ana Rossi', GIT_COMMITTER_EMAIL: 'ana@example.com' };
const ENV = { ...process.env, ...IDENTITY };
const PAGE = 'src/routes/+page.svelte';
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'branch-pr-shots-'));
const bare = mkdtempSync(join(tmpdir(), 'branch-pr-bare-'));
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const run = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' });
const git = (...args: string[]) => run(root, ...args);
run(bare, 'init', '-q', '--bare', '-b', 'main');
git('init', '-q', '-b', 'main');
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n.feega\nvite.config.js.timestamp-*\n');
git('add', '-A');
git('commit', '-q', '-m', 'Add the site');
git('remote', 'add', 'origin', 'git@github.com:acme/shop.git');
git('remote', 'set-url', '--push', 'origin', bare);
git('push', '-q', 'origin', 'main');
git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
git('switch', '-q', '-c', 'feat/pricing-table');
git('commit', '-q', '--allow-empty', '-m', 'Add pricing table');
git('commit', '-q', '--allow-empty', '-m', 'Style the pricing table');

let existing = '[]';
const gh = async (args: string[]) => {
  if (args[0] === 'pr' && args[1] === 'create') {
    existing = JSON.stringify([{ number: 12, url: PR_URL, state: 'OPEN', isDraft: false, statusCheckRollup: [{ status: 'COMPLETED', conclusion: 'SUCCESS' }, { status: 'COMPLETED', conclusion: 'SUCCESS' }, { status: 'IN_PROGRESS', conclusion: '' }] }]);

    return { code: 0, out: `${PR_URL}\n`, err: '' };
  }

  return { code: 0, out: args[0] === 'pr' ? existing : '', err: '' };
};
const run_ = nodeGit(root, ENV);
const branches = gitBranches({ run: run_, open: async () => undefined });
const pulls = pullRequests({ run: run_, gh });
const panel = await openPanel(root, DARK);
const { page } = panel;
await page.waitForTimeout(SETTLE_MS);

const feed = async () => {
  await panel.reply({ kind: ToView.GitBranches, view: await branches.view() });
  await panel.reply({ kind: ToView.GitPull, view: await pulls.view() });
};
const shot = async (name: string) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(SHOTS, `${name}.png`), clip: { x: 0, y: 0, width: 1440, height: 900 } });
};
const button = page.locator('[data-testid=branch-button]');
const popover = page.locator('[data-testid=branch-popover]');

await feed();
await button.waitFor();
await button.click();
await popover.waitFor();
await feed();
assert.equal(await page.locator('[data-testid=branch-new]').count(), 1);
await page.locator('[data-testid=pr-row]').waitFor();
await shot('1-menu-new-rows');

writeFileSync(join(root, PAGE), `<!-- edited -->\n${execFileSync('cat', [join(root, PAGE)], { encoding: 'utf8' })}`);
await page.keyboard.press('Escape');
await feed();
const refused = await branches.switchBranch('main');
assert.equal(refused.outcome, BranchOutcome.Dirty);
await button.click();
await popover.waitFor();
await panel.reply({ kind: ToView.GitBranchResult, outcome: refused.outcome, text: refused.text });
await page.locator('[data-testid=branch-refused]').waitFor();
assert.equal(await page.locator('[data-testid=branch-refused] button').count(), 3);
await shot('2-dirty-refusal-three-buttons');

await page.locator('[data-testid=branch-move]').click();
await page.locator('[data-testid=branch-new-form]').waitFor();
await shot('3-move-changes-name');
await page.keyboard.press('Escape');

await feed();
await button.click();
await popover.waitFor();
await page.locator('[data-testid=pr-row]').click();
await page.locator('[data-testid=pr-submenu]').waitFor();
await page.locator('[data-testid=pr-warning]').waitFor();
await shot('4-pull-request-form');

const made = await pulls.create({ base: 'main', title: 'Add pricing table', body: '- Add pricing table\n- Style the pricing table', draft: PullDraft.No, push: PullPush.Push });
assert.equal(made.outcome, BranchOutcome.Done);
assert.equal(git('rev-parse', 'HEAD').trim(), run(bare, 'rev-parse', 'feat/pricing-table').trim());
await panel.reply({ kind: ToView.GitBranchResult, outcome: made.outcome, text: made.text, url: made.url });
await page.locator('[data-testid=pr-created]').waitFor();
await shot('5-pull-request-created');

await panel.reply({ kind: ToView.GitBranchResult, outcome: BranchOutcome.Failed, text: '' });
await panel.reply({ kind: ToView.GitPull, view: await pulls.view() });
await page.keyboard.press('Escape');
await page.keyboard.press('Escape');
await popover.waitFor({ state: 'detached' });
await button.click();
await popover.waitFor();
await panel.reply({ kind: ToView.GitPull, view: await pulls.view() });
await page.locator('[data-testid=pr-existing]').waitFor();
await shot('6-open-pull-request');
await panel.close();
process.exit(0);
