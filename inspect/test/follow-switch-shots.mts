import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const IDENTITY = { GIT_AUTHOR_NAME: 'Demo', GIT_AUTHOR_EMAIL: 'demo@example.com', GIT_COMMITTER_NAME: 'Demo', GIT_COMMITTER_EMAIL: 'demo@example.com' };
const SETTLE_MS = 4000;
const HOLD_MS = 2200;
const FOLLOW_TIMEOUT_MS = 60_000;

const parent = realpathSync(mkdtempSync(join(tmpdir(), 'follow-timing-')));
const root = join(parent, 'site');
mkdirSync(root);
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, env: { ...process.env, ...IDENTITY }, encoding: 'utf8' });
git('init', '-q', '-b', 'main');
git('add', '-A');
git('commit', '-q', '-m', 'first');

const panel = await openPanel(
  root,
  process.env.SHOT_THEME === 'light' ? LIGHT : DARK,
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
await page.locator('[data-testid=chat-footer-follow]').waitFor({ timeout: 15_000 });
await page.waitForTimeout(Number(process.env.PREWAIT_MS ?? 0));

const shots = process.env.SHOTS_DIR!;
const theme = process.env.SHOT_THEME ?? 'dark';
const SWITCH_STILL_MS = 900;
mkdirSync(shots, { recursive: true });

await page.locator('[data-testid=chat-footer-follow]').click();
await page.waitForTimeout(SWITCH_STILL_MS);
await page.screenshot({ scale: 'css', path: join(shots, `follow-${theme}.png`) });
await page.locator('[data-testid=worktree-back]').waitFor({ timeout: FOLLOW_TIMEOUT_MS });
await page.waitForTimeout(HOLD_MS);

await page.locator('[data-testid=worktree-back]').click();
await page.waitForTimeout(SWITCH_STILL_MS);
await page.screenshot({ scale: 'css', path: join(shots, `back-${theme}.png`) });
await page.locator('[data-testid=chat-footer-follow]').waitFor({ timeout: FOLLOW_TIMEOUT_MS });
await panel.close();
process.exit(0);
