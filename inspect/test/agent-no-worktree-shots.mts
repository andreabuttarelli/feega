import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/agent-no-worktree');
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const SETTLE_MS = 4000;
const PAGE = 'src/routes/+page.svelte';
const IDENTITY = { GIT_AUTHOR_NAME: 'Demo', GIT_AUTHOR_EMAIL: 'demo@example.com', GIT_COMMITTER_NAME: 'Demo', GIT_COMMITTER_EMAIL: 'demo@example.com' };
mkdirSync(SHOTS, { recursive: true });

const parent = realpathSync(mkdtempSync(join(tmpdir(), 'agent-no-worktree-shots-')));
const root = join(parent, 'site');
mkdirSync(root);
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, env: { ...process.env, ...IDENTITY }, encoding: 'utf8' });
git('init', '-q', '-b', 'main');
git('add', '-A');
git('commit', '-q', '-m', 'first');
const original = readFileSync(join(root, PAGE), 'utf8');
const trees = join(parent, '.feega-worktrees');

const panel = await openPanel(
  root,
  DARK,
  undefined,
  { env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }), open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps) },
  { session: true, runs: true }
);
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 1000 });
await page.waitForTimeout(SETTLE_MS);

await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'ui-polisher', name: 'UI Polisher', role: 'Tidy', provider: 'opencode', instructions: 'Fix spacing.' }] }, '*'));
await page.waitForTimeout(600);
await page.locator('[data-testid=rail-agent][data-slug=ui-polisher]').click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });
const input = page.locator('[data-testid=ai-input]');

await input.fill('echo');
await input.press('Enter');
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });
await page.waitForTimeout(SETTLE_MS);
assert.equal(await page.locator('[data-testid=run-banner]').count(), 0, 'a question shows no worktree banner');
assert.equal(existsSync(trees), false, 'a question creates no worktree');
await page.screenshot({ path: join(SHOTS, '1-question.png') });

await input.fill('disk src/routes/+page.svelte');
await input.press('Enter');
await page.waitForTimeout(SETTLE_MS);

assert.equal(await page.locator('[data-testid=run-banner]').count(), 0, 'an edit shows no worktree banner');
assert.equal(await page.locator('[data-testid=ai-run-note]').count(), 0);
assert.equal(existsSync(trees) ? readdirSync(trees).length : 0, 0, 'no worktree');
assert.notEqual(readFileSync(join(root, PAGE), 'utf8'), original, 'the change is in the project folder');
await page.screenshot({ path: join(SHOTS, '2-edit-in-project.png') });
await panel.close();
process.exit(0);
