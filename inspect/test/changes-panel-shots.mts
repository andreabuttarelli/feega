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
  { id: 2, at: 'src/routes/+page.svelte:20:3', prop: 'color', value: '#ff5533', scope: '', files: ['src/routes/+page.svelte'], time: NOW - 50000 },
  { id: 3, at: 'src/lib/Nav.svelte:8:1', prop: 'gap', value: '8px', scope: 'hover', files: ['src/lib/Nav.svelte'], time: NOW - 30000 },
  { id: 4, at: 'src/app.css:3:1', prop: 'font-size', value: '18px', scope: '', files: ['src/app.css'], time: NOW - 10000 }
];
const view = { state: 'ready', branch: 'main', upstream: 'origin/main', remote: 'origin', ahead: 1, behind: 0, feega: ['src/routes/+page.svelte', 'src/lib/Nav.svelte', 'src/app.css'], others: [], message: 'Update padding, color and gap', open: false, host: 'github' };

await page.locator('[data-testid=changes-trigger]').click();
await page.evaluate((r) => window.postMessage({ kind: 'history', changes: r, canUndo: true, canRedo: false }, '*'), rows);
await page.evaluate((v) => window.postMessage({ kind: 'git', view: v }, '*'), view);
await shot('1-default');

await page.locator('[data-testid=git-toggle]').click();
await page.evaluate((v) => window.postMessage({ kind: 'git', view: v }, '*'), { ...view, open: true });
await shot('2-composer-expanded');
await page.evaluate((v) => window.postMessage({ kind: 'git', view: v }, '*'), view);

await page.locator('[data-testid=discard-all]').click();
await shot('3-discard-confirm');
console.log('focused', await page.evaluate(() => document.activeElement?.getAttribute('data-testid')));
await panel.close();
process.exit(0);
