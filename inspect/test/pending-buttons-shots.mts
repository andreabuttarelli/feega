import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gitBranches } from '../src/host/branches/git-branches.ts';
import { nodeGit } from '../src/host/node-git.ts';
import { ToHost, ToView } from '../src/messages.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 800;
const HOST_DELAY_MS = 1500;
const SPINNER_WAIT_MS = 500;
const IDENTITY = { GIT_AUTHOR_NAME: 'Ana Rossi', GIT_AUTHOR_EMAIL: 'ana@example.com', GIT_COMMITTER_NAME: 'Ana Rossi', GIT_COMMITTER_EMAIL: 'ana@example.com' };
const ENV = { ...process.env, ...IDENTITY };
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'pending-shots-'));
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, env: ENV, encoding: 'utf8' });
git('init', '-q', '-b', 'main');
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n.feega\nvite.config.js.timestamp-*\n');
git('add', '-A');
git('commit', '-q', '-m', 'Add the site');
git('switch', '-q', '-c', 'feat/pricing-table');
git('commit', '-q', '--allow-empty', '-m', 'Add pricing table');
git('switch', '-q', 'main');

const branches = gitBranches({ run: nodeGit(root, ENV), open: async () => undefined });
const panel = await openPanel(root, DARK);
const { page } = panel;
await page.waitForTimeout(SETTLE_MS);

await page.evaluate((delay) => {
  const w = window as unknown as { toHost: (m: { kind: string }) => Promise<unknown>; __sent: { kind: string }[] };
  const original = w.toHost;
  w.__sent = [];
  w.toHost = (m) => {
    w.__sent.push(m);
    return new Promise((resolve) => setTimeout(() => resolve(original(m)), delay));
  };
}, HOST_DELAY_MS);

const sentOf = (kind: string) => page.evaluate((k) => (window as unknown as { __sent: { kind: string }[] }).__sent.filter((m) => m.kind === k).length, kind);
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const spinning = (selector: string) => page.locator(`${selector}[aria-busy=true][data-spinning]`);

await panel.reply({ kind: ToView.GitBranches, view: await branches.view() });
await page.locator('[data-testid=feega-menu]').click();

await page.waitForTimeout(600);
await page.getByRole('menuitem', { name: 'Settings' }).hover();
await page.waitForTimeout(500);
await page.getByRole('menuitem', { name: 'General' }).hover();
await page.waitForTimeout(500);
const toggle = page.locator('[role=switch]').first();
await toggle.waitFor({ state: 'attached' });
await toggle.evaluate((node) => {
  node.dispatchEvent(new Event('change', { bubbles: true }));
  node.dispatchEvent(new Event('change', { bubbles: true }));
});
await page.waitForTimeout(SPINNER_WAIT_MS);
assert.equal(await toggle.getAttribute('aria-busy'), 'true');
await shot('1-settings-toggle-pending');
assert.equal(await sentOf(ToHost.Setting), 1, 'settings toggle fired once');
await page.waitForTimeout(HOST_DELAY_MS + 500);
assert.equal(await toggle.getAttribute('aria-busy'), null);
await page.keyboard.press('Escape');

await page.keyboard.press('Escape');
await page.locator('[data-testid=feega-menu]').click();
await page.locator('[data-testid=menu-branch]').click();
const target = page.locator('[data-testid=branch-item][data-branch="feat/pricing-table"]');
await target.waitFor();
await target.dblclick();
await page.waitForTimeout(SPINNER_WAIT_MS);
await spinning('[data-testid=branch-item]').first().waitFor();
await shot('2-branch-switch-pending');
assert.equal(await sentOf(ToHost.GitSwitch), 1, 'branch switch fired once');
await panel.reply({ kind: ToView.GitBranchResult, outcome: 'done' as never, text: '' });
await page.waitForTimeout(200);
assert.equal(await page.locator('[data-testid=branch-item][aria-busy=true]').count(), 0);
await page.keyboard.press('Escape');

await page.keyboard.press('Escape');
const talk = page.locator('[data-testid=talk-button]');
await talk.dblclick();
await page.waitForTimeout(SPINNER_WAIT_MS);
await spinning('[data-testid=talk-button]').waitFor();
await shot('3-talk-pending');
assert.equal(await sentOf(ToHost.TalkStart), 1, 'talk fired once');

await panel.close();
process.exit(0);
