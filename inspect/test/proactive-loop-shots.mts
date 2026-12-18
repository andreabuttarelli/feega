import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DEFAULT_AGENTS } from '../src/agents/agent-def.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/proactive');
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const ADAPTER = process.env.CLAUDE_ADAPTER!;
const WAIT_MS = Number(process.env.WAIT_MS ?? 240000);
const POLL_MS = 10000;
const LOG = join(SHOTS, 'proactive.log');
mkdirSync(SHOTS, { recursive: true });

const root = realpathSync(mkdtempSync(join(tmpdir(), 'proactive-')));
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');
appendFileSync(join(root, 'src/routes/+page.svelte'), '\n<img src="/favicon.png" width="40" height="40">\n');
const identity = { GIT_AUTHOR_NAME: 'D', GIT_AUTHOR_EMAIL: 'd@e.com', GIT_COMMITTER_NAME: 'D', GIT_COMMITTER_EMAIL: 'd@e.com' };
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, env: { ...process.env, ...identity } });
git('init', '-q', '-b', 'main');
git('add', '-A');
git('commit', '-q', '-m', 'first');

let opens = 0;
const panel = await openPanel(
  root,
  DARK,
  undefined,
  {
    env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/claude', appName: '', extensions: [] }),
    open: (_launch, deps) => (opens++, openAcpAgent({ command: process.execPath, args: [ADAPTER] }, deps))
  },
  { session: true, runs: true }
);
const { page } = panel;
page.on('console', (m) => appendFileSync(LOG, `console ${m.text().slice(0, 400)}\n`));
await page.setViewportSize({ width: 1440, height: 900 });
await page.evaluate((agents) => window.postMessage({ kind: 'agent-defs', agents }, '*'), DEFAULT_AGENTS);
await page.evaluate(() => window.postMessage({ kind: 'onboarding', state: 'seen' }, '*'));
const state = () =>
  page.evaluate(() => ({
    swipe: document.querySelector('[data-testid=swipe-link]')?.textContent ?? null,
    agents: [...document.querySelectorAll('[data-testid=rail-agent]')].map((el) => (el as HTMLElement).dataset.slug + ':' + el.className),
    frames: document.querySelectorAll('[data-testid=pages-canvas] iframe').length
  }));
const started = Date.now();
while (Date.now() - started < WAIT_MS) {
  await page.waitForTimeout(POLL_MS);
  appendFileSync(LOG, `${Math.round((Date.now() - started) / 1000)}s ${JSON.stringify(await state())} opens=${opens}\n`);
  await page.screenshot({ path: join(SHOTS, 'latest.png') });
}
await page.screenshot({ path: join(SHOTS, 'final.png') });
await page.locator('[data-testid=swipe-link]').click();
await page.waitForTimeout(1500);
await page.screenshot({ path: join(SHOTS, 'swipe.png') });
console.log('opens', opens);
process.exit(0);
