import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'changes-shots-'));
  cpSync(SOURCE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Shots');
  git('config', 'user.email', 'shots@example.com');
  execFileSync('sh', ['-c', 'printf "node_modules\\n" > .gitignore'], { cwd: root });
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');
  return root;
}

const panel = await openPanel(prepared(), DARK);
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(800);

const shot = async (name: string) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

const NOW = Date.now();
const rows = [
  { id: 1, at: 'src/routes/+page.svelte:12:3', prop: 'padding', value: '24px', scope: '', files: ['src/routes/+page.svelte'], time: NOW - 60000 },
  { id: 2, at: 'src/lib/Nav.svelte:8:1', prop: 'gap', value: '8px', scope: 'hover', files: ['src/lib/Nav.svelte'], time: NOW - 30000 }
];
const base = { state: 'ready', branch: 'dev', upstream: 'origin/dev', remote: 'origin', ahead: 0, behind: 0, feega: [], others: [], message: '', open: false, host: 'github' };
const bview = { state: 'ready', branch: 'dev', detached: null, dirty: 0, branches: [{ name: 'dev', current: true, at: NOW }], worktrees: [{ path: '/tmp/site', branch: 'dev', current: true }], commits: [], canOpenWorktree: true };
const feed = async (changes: unknown[], view: object) => {
  await page.evaluate((r) => window.postMessage({ kind: 'history', changes: r, canUndo: true, canRedo: false }, '*'), changes);
  await page.evaluate((v) => window.postMessage({ kind: 'git-branches', view: v }, '*'), bview);
  await page.evaluate((v) => window.postMessage({ kind: 'git', view: v }, '*'), view);
};
await page.locator('[data-mode=design]').first().click();
await page.waitForTimeout(1200);
await feed([], { ...base, behind: 1 });
await page.getByText('Changes', { exact: true }).first().click();
await page.waitForTimeout(500);
await shot('1-no-changes-behind');
await feed(rows, { ...base, feega: ['src/routes/+page.svelte', 'src/lib/Nav.svelte'], message: 'Update padding and gap' });
await shot('2-with-changes');
await feed([], base);
await shot('3-no-changes-up-to-date');
await panel.close();
process.exit(0);
