import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/chat-worktree');
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const SETTLE_MS = 4000;
const PAGE = 'src/routes/+page.svelte';
const IDENTITY = { GIT_AUTHOR_NAME: 'Demo', GIT_AUTHOR_EMAIL: 'demo@example.com', GIT_COMMITTER_NAME: 'Demo', GIT_COMMITTER_EMAIL: 'demo@example.com' };
mkdirSync(SHOTS, { recursive: true });

const parent = realpathSync(mkdtempSync(join(tmpdir(), 'chat-worktree-shots-')));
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

await input.fill('park');
await input.press('Enter');
const banner = page.locator('[data-testid=run-banner]');
await banner.waitFor({ timeout: 15_000 });
assert.equal(await page.locator('[data-testid=run-banner-text]').textContent(), 'Working in its own copy · Follow live');
await page.screenshot({ path: join(SHOTS, '1-banner-working.png') });

await page.locator('[data-testid=run-banner-follow]').click();
await page.locator('[data-testid=run-banner-back]').waitFor({ timeout: 10_000 });
assert.match((await page.locator('[data-testid=run-banner-text]').textContent()) ?? '', /^Following /);
await page.screenshot({ path: join(SHOTS, '2-banner-following.png') });

await page.locator('[data-testid=run-banner-back]').click();
await page.locator('[data-testid=run-banner-follow]').waitFor({ timeout: 10_000 });

await page.locator('[data-testid=ai-cancel]').click();
await page.locator('[data-testid=run-banner-apply]').waitFor({ timeout: 15_000 });
await page.screenshot({ path: join(SHOTS, '3-banner-finished.png') });

await input.fill('disk src/routes/+page.svelte');
await input.press('Enter');
await page.locator('[data-testid=agent-review][data-status=review]').waitFor({ timeout: 20_000 });
await page.waitForTimeout(SETTLE_MS);

const worktrees = existsSync(trees) ? readdirSync(trees) : [];
assert.equal(worktrees.length, 1, 'one worktree for the one chat');
assert.equal(readFileSync(join(root, PAGE), 'utf8'), original, 'the main checkout is untouched');
assert.notEqual(readFileSync(join(trees, worktrees[0], PAGE), 'utf8'), original, 'the change is in the worktree');
assert.equal(git('status', '--porcelain').trim(), '');
await page.screenshot({ path: join(SHOTS, '4-second-turn.png') });
await panel.close();
process.exit(0);
