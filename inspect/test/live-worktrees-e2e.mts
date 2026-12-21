process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { chmodSync, cpSync, existsSync, readFileSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';
import { openDesign, skipOnboarding } from '../../npx/test/intro.mjs';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'live-worktrees-shots');
const VIDEO = process.env.VIDEO_DIR;
const FIXTURE_MODULES = '/Users/andreabuttarelli/Documents/GitHub/dazero/inspect/test/fixtures/node_modules';
const CLI = here('../../npx/dist/cli.cjs');
const FAKE = here('../src/host/ai/fake-acp-agent.mjs');
const PORT = Number(process.env.EDITOR_PORT ?? 4731);
const READY_MS = 120_000;
const EDIT_PAUSE_MS = '1500';
const SWITCH_BUDGET_MS = 3000;
const IDENTITY = { GIT_AUTHOR_NAME: 'Ana Rossi', GIT_AUTHOR_EMAIL: 'ana@example.com', GIT_COMMITTER_NAME: 'Ana Rossi', GIT_COMMITTER_EMAIL: 'ana@example.com' };
mkdirSync(SHOTS, { recursive: true });

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'live-wt-')));
const home = join(scratch, 'home');
const bin = join(scratch, 'bin');
const root = join(scratch, 'site');
mkdirSync(home);
mkdirSync(bin);
writeFileSync(join(bin, 'opencode'), `#!/bin/sh\necho "$(date) cwd=$PWD args=$@" >> "${join(scratch, 'agent.log')}"\nexec "${process.execPath}" "${FAKE}" "$@" 2>> "${join(scratch, 'agent.log')}"\n`);
chmodSync(join(bin, 'opencode'), 0o755);

cpSync(here('./fixtures/vite-vanilla'), root, { recursive: true });
symlinkSync(FIXTURE_MODULES, join(root, 'node_modules'));
writeFileSync(join(root, 'about.html'), '<!doctype html><html><head><meta charset="utf-8" /><title>About</title></head><body><main><h1>About Northwind</h1><p>We make launch plans.</p></main></body></html>\n');
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n.feega\nvite.config.js.timestamp-*\n');
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: { ...process.env, ...IDENTITY }, encoding: 'utf8' }).trim();
sh(root, 'init', '-q', '-b', 'main');
sh(root, 'add', '-A');
sh(root, 'commit', '-q', '-m', 'Add the site');

const env = {
  ...process.env,
  ...IDENTITY,
  HOME: home,
  PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin:/usr/sbin:/sbin`,
  FEEGA_RUNS_DIR: join(home, 'runs'),
  FEEGA_SETTINGS_FILE: join(scratch, 'settings.json'),
  FEEGA_STOP_ON_STDIN_END: '1',
  FEEGA_TELEMETRY: '0',
  DO_NOT_TRACK: '1',
  FAKE_EDIT_PAUSE_MS: EDIT_PAUSE_MS,
  ...(process.env.REAL_CLAUDE ? { FAKE_EDIT_STEPS: '6' } : {})
};
writeFileSync(join(scratch, 'settings.json'), JSON.stringify({ 'feegaInspect.autoReplayFlows': false }));

let cli: ChildProcess | null = null;
const cliLog: string[] = [];

function startCli(): Promise<string> {
  cli = spawn(process.execPath, [CLI, root, '--port', String(PORT), '--no-open'], { stdio: ['pipe', 'pipe', 'pipe'], env, cwd: scratch });
  const log = cliLog;

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`the editor did not start:\n${log.join('')}`)), READY_MS);
    const read = (data: Buffer) => {
      log.push(data.toString());
      const found = data.toString().match(/editor ready on (https?:\/\/\S+)/);
      if (found) {
        clearTimeout(timer);
        resolve(found[1]);
      }
    };
    cli!.stdout!.on('data', read);
    cli!.stderr!.on('data', (data) => log.push(data.toString()));
    cli!.once('exit', () => (clearTimeout(timer), reject(new Error(`the editor exited:\n${log.join('')}`))));
  });
}

const CARD = '[data-testid=pages-canvas] [data-key^="/::"] iframe';
const frameText = (page: Page, selector = 'h1', card = CARD) => page.frameLocator(card).first().locator(selector).first().textContent({ timeout: 1000 }).catch(() => null);

async function until(what: string, check: () => Promise<boolean>, ms = 60_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) {
      return;
    }
    await new Promise((done) => setTimeout(done, 150));
  }
  throw new Error(`timed out waiting for ${what}`);
}

const url = await startCli();
console.log('editor at', url);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', ...(VIDEO ? { recordVideo: { dir: VIDEO, size: { width: 1440, height: 900 } } } : {}) });
const page = await context.newPage();
page.on('pageerror', (error) => console.log('PAGEERROR', error.message));
page.on('console', (message) => message.type() === 'error' && console.log('CONSOLE', message.text().slice(0, 200)));

const shot = async (name: string) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

try {
  await page.goto(url);
  await skipOnboarding(page);
  await page.locator('[data-testid=pages-canvas]').waitFor({ timeout: 90_000 });
  await openDesign(page);
  await skipOnboarding(page);
  await until('design mode', async () => {
    (await page.getByTestId('design-mode').getAttribute('aria-checked')) !== 'true' && (await page.getByTestId('design-mode').evaluate((button) => (button as HTMLElement).click()));
    return (await page.getByTestId('design-mode').getAttribute('aria-checked')) === 'true';
  }, 20_000);
  console.log('cards', await page.locator('[data-testid=pages-canvas] [data-key]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-key'))));
  await until('the home page in the canvas', async () => (await frameText(page)) === 'Plan your launch in an afternoon');
  await skipOnboarding(page);
  await shot('1-main-canvas');

  const startTask = async (prompt: string) => {
    await page.locator('[data-testid=rail-branches]').click();
    await page.locator('[data-testid=worktree-new]').click();
    await page.locator('[data-testid=worktree-task-input]').fill(prompt);
    await page.locator('[data-testid=worktree-task-start]').click();
    await page.locator('[data-testid=worktree-note]').waitFor({ state: 'detached', timeout: 1000 }).catch(() => undefined);
  };

  await startTask('edits index.html');
  await until('the first agent worktree', async () => (await page.locator('[data-testid=worktree-branch][data-branch^="feega/agent-"]').count()) >= 1, 60_000);
  await shot('2-first-agent-started');
  await page.keyboard.press('Escape');

  await startTask('edits index.html');
  await until('the second agent worktree', async () => (await page.locator('[data-testid=worktree-branch][data-branch^="feega/agent-"]').count()) >= 2, 180_000);
  await shot('3-second-agent-started');
  await page.keyboard.press('Escape');

  const EXTRA_TASKS = Number(process.env.EXTRA_TASKS ?? 0);
  for (let more = 0; more < EXTRA_TASKS; more++) {
    await startTask('edits index.html');
    await until('another agent worktree', async () => (await page.locator('[data-testid=worktree-branch][data-branch^="feega/agent-"]').count()) >= 3 + more, 180_000);
    await page.keyboard.press('Escape');
  }
  if (EXTRA_TASKS > 0) {
    const cdp = await browser.newBrowserCDPSession();
    const cpu = async () => (await cdp.send('SystemInfo.getProcessInfo')).processInfo.reduce((sum, each) => sum + each.cpuTime, 0);
    const cores = async (ms: number) => {
      const from = await cpu();
      await page.waitForTimeout(ms);

      return ((await cpu()) - from) / (ms / 1000);
    };
    await page.waitForTimeout(10_000);
    const closed = await cores(8000);
    await page.locator('[data-testid=worktree-indicator]').click();
    await page.locator('[data-testid=worktree-switcher]').waitFor();
    await page.waitForTimeout(5000);
    const opened = await cores(8000);
    console.log('THUMB FRAMES', await page.locator('[data-testid=switcher-thumb] iframe').count(), 'ROWS', await page.locator('[data-testid=switcher-row]').count());
    console.log(`CPU cores (browser, all processes): switcher closed ${closed.toFixed(2)}, open ${opened.toFixed(2)}`);
    await shot('probe-switcher');
    cli?.stdin?.end();
    await new Promise((done) => setTimeout(done, 3000));
    cli?.kill('SIGTERM');
    process.exit(0);
  }

  const trees = sh(root, 'worktree', 'list', '--porcelain').split('\n\n').flatMap((block) => {
    const dir = block.match(/^worktree (.+)$/m)?.[1];
    const branch = block.match(/^branch refs\/heads\/(.+)$/m)?.[1];
    return dir && branch?.startsWith('feega/agent-') ? [{ dir, branch, id: basename(dir) }] : [];
  });
  console.log('agent worktrees', trees);
  assert.equal(trees.length, 2);
  const launched = [...readFileSync(join(scratch, 'agent.log'), 'utf8').matchAll(/cwd=\S+\/(\w+) args/g)].map((found) => found[1]);
  const [first, second] = launched.map((id) => trees.find((tree) => tree.id === id)!);

  const switchTo = async (branch: string, want: string, selector = 'h1') => {
    const began = Date.now();
    await page.locator('[data-testid=worktree-indicator]').click();
    await page.locator(`[data-testid=switcher-row][data-branch="${branch}"]`).click();
    await until(`the canvas to show ${want}`, async () => ((await frameText(page, selector)) ?? '').includes(want), 60_000);

    return Date.now() - began;
  };

  assert.equal(await page.getByTestId('design-mode').getAttribute('aria-checked'), 'true', 'starting tasks keeps the mode');
  await page.waitForTimeout(6000);
  await page.locator('[data-testid=worktree-indicator]').click();
  await page.locator('[data-testid=worktree-switcher]').waitFor();
  await page.waitForTimeout(5000);
  await shot('4-switcher-live');
  console.log('rows', await page.locator('[data-testid=switcher-row]').evaluateAll((nodes) => nodes.map((node) => `${node.getAttribute('data-branch')}:${node.getAttribute('data-live')}`)));
  console.log('thumb frames', await page.locator('[data-testid=switcher-thumb] iframe').count());
  await page.keyboard.press('Escape');

  const coldMs = await switchTo(first.branch, first.id);
  console.log(`switch to ${first.branch} (cold): ${coldMs} ms`);
  const seen = new Set<string>();
  let flashed = false;
  for (let tick = 0; tick < 40; tick++) {
    seen.add((await frameText(page)) ?? '');
    if (!flashed && (await page.locator('[data-testid=pages-canvas] [data-testid=agent-flash]').count()) > 0) {
      flashed = true;
      await shot('5c-flash');
    }
    await page.waitForTimeout(250);
  }
  console.log('HMR headings seen live', [...seen]);
  assert.ok(process.env.REAL_CLAUDE || seen.size >= 2, 'the preview changes live while the agent edits');
  await shot('5-worktree-a-live');
  const strip = page.locator('[data-testid=live-strip]');
  await strip.waitFor({ timeout: 10_000 });
  console.log('strip:', (await strip.textContent())?.replace(/\s+/g, ' '));
  await page.waitForTimeout(1500);
  assert.ok(flashed, 'the changed element lights up on its card');
  console.log('flash outline shown on the canvas card');

  if (process.env.REAL_CLAUDE) {
    const realHome = process.env.REAL_HOME!;
    const turn = spawn('claude', ['-p', 'In index.html change the text of the first <p> to exactly: Edited by real Claude. Touch nothing else.', '--permission-mode', 'acceptEdits', '--no-session-persistence'], { cwd: first.dir, env: { ...process.env, HOME: realHome, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let said = '';
    turn.stdout.on('data', (chunk) => (said += chunk));
    turn.stderr.on('data', (chunk) => (said += chunk));
    turn.on('error', (error) => console.log('CLAUDE SPAWN ERROR', error.message));
    turn.on('exit', (code) => console.log('CLAUDE EXIT', code, said.slice(0, 300), readFileSync(join(first.dir, 'index.html'), 'utf8').slice(0, 400)));
    const began = Date.now();
    await until('real Claude edit to land in the canvas', async () => ((await frameText(page, 'p')) ?? '').includes('Edited by real Claude'), 150_000);
    console.log(`REAL CLAUDE: edit visible live after ${Date.now() - began} ms; reply: ${said.slice(0, 120)}`);
    await shot('5b-real-claude');
  }
  await page.locator('[data-testid=live-follow]').click();
  const hotMs = await switchTo(second.branch, second.id);
  console.log(`switch to ${second.branch}: ${hotMs} ms`);
  await until('the second agent heading', async () => ((await frameText(page, 'h1', '[data-testid=pages-canvas] iframe')) ?? '').includes(second.id), 30_000).catch(() => console.log('second heading not matched'));
  console.log('cards', await page.locator('[data-testid=pages-canvas] [data-key]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-key'))));
  await page.waitForTimeout(3000);
  await shot('6-worktree-b-follow');

  const before = await page.locator('[data-testid=worktree-indicator]').textContent();
  await page.keyboard.press('Alt+BracketRight');
  await until('the keyboard cycle to change the branch', async () => (await page.locator('[data-testid=worktree-indicator]').textContent()) !== before, 30_000);
  console.log('keyboard cycle:', before, '->', await page.locator('[data-testid=worktree-indicator]').textContent());
  await shot('7-keyboard-cycle');

  const backMs = await switchTo(first.branch, first.id);
  console.log(`switch back to ${first.branch} (warm): ${backMs} ms`);
  assert.ok(backMs < SWITCH_BUDGET_MS, `warm switch under ${SWITCH_BUDGET_MS} ms`);

  const ports = sh(root, 'worktree', 'list').split('\n').length;
  const listening = execFileSync('sh', ['-c', `lsof -iTCP -sTCP:LISTEN -nP | grep node | awk '{print $9}' | sort | uniq -c | awk '$1>1' | wc -l`], { encoding: 'utf8' }).trim();
  console.log('worktrees', ports, 'duplicate listeners', listening);

  await page.locator('[data-testid=rail-branches]').click();
  await page.locator('[data-testid=worktree-compare]').first().waitFor();
  await shot('8-panel');
  await page.locator(`[data-testid=worktree-compare][data-branch="${second.branch}"]`).click();
  await page.locator('[data-testid=compare-frame]').nth(1).waitFor({ timeout: 90_000 });
  await page.waitForTimeout(5000);
  await shot('9-compare');
  await page.locator('[data-testid=compare-files] li').first().waitFor();
  await page.locator('[data-testid=compare-diff]').click();
  await page.locator('[data-testid=compare-stat]').waitFor({ timeout: 120_000 });
  await shot('10-compare-diff');
  await page.locator('[data-testid=compare-diff]').click();
  await page.locator('[data-testid=compare-discard]').click();
  await page.locator('[data-testid=confirm-discard]').click();
  await page.locator('[data-testid=confirm-discard-force]').click({ timeout: 15_000 });
  await page.waitForFunction(() => !document.querySelector('[data-testid=compare]'), null, { timeout: 60_000 });
  await shot('11-after-discard');
  console.log('worktrees after discard:\n' + sh(root, 'worktree', 'list'));
  console.log('RESULT ok');
} catch (error) {
  await page.screenshot({ path: join(SHOTS, 'failure.png') }).catch(() => undefined);
  console.log('BODY', (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 1500));
  console.log('AGENTLOG', (existsSync(join(scratch, 'agent.log')) ? readFileSync(join(scratch, 'agent.log'), 'utf8') : 'no agent launched'));
  console.log('WORKTREES\n' + sh(root, 'worktree', 'list'));
  console.log('PAGES', await page.locator('[data-testid=pages-canvas]').count(), 'cards', await page.locator('[data-testid=pages-canvas] [data-key]').count(), 'body-classes', await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].map((n) => n.getAttribute('data-testid')).filter((t) => /canvas|view|frame|board|page/.test(t!)).slice(0, 30).join(',')));
  console.log('KEYS', await page.locator('[data-testid=pages-canvas] [data-key]').evaluateAll((n) => n.map((x) => x.getAttribute('data-key'))));
  console.log('IFRAMES', await page.locator('iframe').evaluateAll((n) => n.map((f) => (f as HTMLIFrameElement).src + ' ' + f.closest('[data-key]')?.getAttribute('data-key'))).catch(() => null));
  console.log('MODE', await page.getByTestId('design-mode').getAttribute('aria-checked').catch(() => null), await frameText(page));
  console.log('NOTE', await page.locator('[data-testid=worktree-note]').textContent().catch(() => null));
  console.log('CLI LOG\n' + cliLog.join('').slice(-4000));
  throw error;
} finally {
  await page.waitForTimeout(500);
  await context.close();
  await browser.close();
  cli?.stdin?.end();
  await new Promise((done) => setTimeout(done, 3000));
  cli?.kill('SIGTERM');
}
process.exit(0);
