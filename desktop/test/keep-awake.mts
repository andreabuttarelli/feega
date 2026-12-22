process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron, type ElectronApplication, type Page } from 'playwright';
import { dismissIntro, skipOnboarding } from '../../npx/test/intro.mjs';

const electronPath: string = createRequire(import.meta.url)('electron');
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const DESKTOP = here('..');
const FAKE = here('../../inspect/src/host/ai/fake-acp-agent.mjs');
const FIXTURE = here('../../inspect/test/fixtures/vite-vanilla');
const FIXTURE_MODULES = '/Users/andreabuttarelli/Documents/GitHub/dazero/inspect/test/fixtures/node_modules';
const SHOTS = process.env.SHOTS_DIR ?? '/private/tmp/claude-501/keep-awake-shots';
const CDP_PORT = Number(process.env.CDP_PORT ?? 9701);
const KEEP_RUNNING = process.env.KEEP_RUNNING ?? 'whileOpen';
const TURN_MS = 25_000;
const SETTLE_MS = 3500;
mkdirSync(SHOTS, { recursive: true });

const scratch = realpathSync(mkdtempSync('/private/tmp/kaw-'));
const userData = join(scratch, 'u');
const home = join(scratch, 'h');
const runs = join(scratch, 'r');
const bin = join(scratch, 'bin');
const root = join(scratch, 'site');
[userData, home, runs, bin].forEach((dir) => mkdirSync(dir));
writeFileSync(join(bin, 'opencode'), `#!/bin/sh\nexec "${process.execPath}" "${FAKE}" "$@"\n`);
chmodSync(join(bin, 'opencode'), 0o755);
cpSync(FIXTURE, root, { recursive: true });
symlinkSync(FIXTURE_MODULES, join(root, 'node_modules'));
const IDENTITY = { GIT_AUTHOR_NAME: 'Ana Rossi', GIT_AUTHOR_EMAIL: 'ana@example.com', GIT_COMMITTER_NAME: 'Ana Rossi', GIT_COMMITTER_EMAIL: 'ana@example.com' };
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, env: { ...process.env, ...IDENTITY }, encoding: 'utf8', timeout: 20_000 });
writeFileSync(join(root, '.gitignore'), 'node_modules\n.feega\n');
git('init', '-q', '-b', 'main');
git('add', '-A');
git('commit', '-q', '-m', 'site');
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [root], skipped: true }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

const run = (file: string, args: string[]) => execFileSync(file, args, { encoding: 'utf8', timeout: 15_000 });

const ours = (): Map<number, string> => {
  const found = new Map<number, string>();
  run('ps', ['-axo', 'pid=,command=']).split('\n').forEach((line) => {
    const match = line.trim().match(/^(\d+)\s+(.*)$/);
    match && match[2]!.includes(scratch) && found.set(Number(match[1]), match[2]!);
  });

  return found;
};

type Block = { owner: number; name: string; kind: string; named: string; forPid: number | null; text: string };

const assertions = (): Block[] => {
  const mine = ours();
  const out = run('pmset', ['-g', 'assertions']);
  const lines = out.split('\n');
  const blocks: Block[] = [];
  for (let i = 0; i < lines.length; i++) {
    const head = lines[i]!.match(/^\s+pid (\d+)\((.*?)\): \[\S+\] \S+ (\w+) named: "(.*)"/);
    if (!head) {
      continue;
    }
    const tail: string[] = [lines[i]!];
    while (i + 1 < lines.length && lines[i + 1]!.startsWith('\t')) {
      tail.push(lines[++i]!);
    }
    const forPid = tail.join('\n').match(/Created for PID: (\d+)/)?.[1];
    blocks.push({ owner: Number(head[1]), name: head[2]!, kind: head[3]!, named: head[4]!, forPid: forPid ? Number(forPid) : null, text: tail.join('\n') });
  }

  return blocks.filter((block) => mine.has(block.owner) || (block.forPid !== null && mine.has(block.forPid)));
};

const SLEEP_KINDS = new Set(['PreventUserIdleSystemSleep', 'NoIdleSleepAssertion', 'PreventSystemSleep']);
const holding = () => assertions().filter((block) => SLEEP_KINDS.has(block.kind));
const describeHolds = () => holding().map((block) => `pid ${block.owner}(${block.name}) ${block.kind} named "${block.named}"${block.forPid ? ` for PID ${block.forPid} = ${ours().get(block.forPid)?.slice(0, 80) ?? '?'}` : ''}`);

const evidence: string[] = [];
const snap = (label: string) => {
  const lines = describeHolds();
  evidence.push(`--- ${label}\n${lines.length ? lines.join('\n') : '(no assertion from Feega)'}`);
  console.log(`--- ${label}\n${lines.length ? lines.join('\n') : '(no assertion from Feega)'}`);

  return lines.length;
};

const until = async (what: string, test: () => boolean | Promise<boolean>, ms = 60_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await test()) {
      return true;
    }
    await sleep(300);
  }
  console.log('timed out waiting for', what);

  return false;
};

const killOurs = (signal: NodeJS.Signals) => {
  [...ours()].forEach(([pid, command]) => {
    if (command.includes(scratch) && pid !== process.pid) {
      try {
        process.kill(pid, signal);
      } catch {
        // already gone
      }
    }
  });
};

let app: ElectronApplication;

const launch = async (): Promise<Page> => {
  app = await _electron.launch({
    executablePath: electronPath,
    args: [DESKTOP, `--user-data-dir=${userData}`, `--remote-debugging-port=${CDP_PORT}`, root],
    env: { ...process.env, ...IDENTITY, HOME: home, FEEGA_HOME: join(scratch, 'fh'), FEEGA_RUNS_DIR: runs, FEEGA_PHONE_BOOK: join(scratch, 'phone.json'), FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin:/usr/sbin:/sbin` }
  });
  await app.firstWindow();
  let page: Page | undefined;
  await until('the editor page', () => ((page = app.context().pages().find((one) => one.url().startsWith('http://127.0.0.1'))), page !== undefined), 120_000);

  return page!;
};

const agentOf = async (page: Page): Promise<string> => {
  const chip = await page.locator('[data-testid=ai-agent]').evaluate((node) => node.outerHTML).catch(() => '');
  const empty = await page.locator('[data-testid=ai-empty]').innerText({ timeout: 1000 }).catch(() => '');

  return `${chip} ${empty}`.replace(/\s+/g, ' ');
};

const ensureFake = async (page: Page) => {
  const seen = await agentOf(page);
  if (!/opencode/i.test(seen) || /claude/i.test(seen)) {
    throw new Error(`the chat is not on the fake agent: ${seen.slice(0, 600)}`);
  }
};

const openChat = async (page: Page) => {
  await page.waitForTimeout(5000);
  await dismissIntro(page);
  await skipOnboarding(page);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=rail-agent]').first().click({ timeout: 90_000 });
  await page.locator('[data-testid=ai-panel]').waitFor({ timeout: 60_000 });
  await page.waitForTimeout(3000);
  if (!/opencode/i.test(await agentOf(page))) {
    await page.locator('[data-testid=ai-agent]').click({ timeout: 20_000 });
    await page.locator('[data-testid=ai-agent-option][data-agent=opencode]').click({ timeout: 20_000 });
    await page.waitForTimeout(2000);
  }
  await ensureFake(page);
};

const turn = async (page: Page, prompt: string) => {
  await ensureFake(page);
  await page.locator('[data-testid=ai-input]').fill(prompt);
  await page.locator('[data-testid=ai-send]').click();
  return page.locator('[data-testid=ai-cancel]').waitFor({ timeout: 60_000 }).then(() => true, () => false);
};

const settings = (extra: Record<string, unknown>) => writeFileSync(join(userData, 'editor-settings.json'), JSON.stringify({ 'feega.agents.keepRunning': KEEP_RUNNING, ...extra }));

const phase = process.env.PHASE ?? 'desktop';

try {
  console.log('scratch', scratch, 'keepRunning', KEEP_RUNNING, 'phase', phase);
  settings({});
  let page = await launch();
  console.log('electron pid', app.process().pid);
  await openChat(page);
  await page.screenshot({ path: join(SHOTS, `${phase}-0-chat.png`) });
  console.log('agent', (await page.locator('[data-testid=ai-panel]').innerText()).replace(/\s+/g, ' ').slice(0, 200));

  check(snap('idle, app open, no turn') === 0, 'idle: nothing held because the app is open');

  const started = await turn(page, `slow ${TURN_MS}`);
  check(started, 'a turn started');
  await sleep(SETTLE_MS);
  check(snap('during a turn') > 0, 'during a turn: the computer is held');
  await page.screenshot({ path: join(SHOTS, `${phase}-1-turn.png`) });
  await page.locator('[data-testid=background-indicator]').click({ timeout: 3000 }).catch(() => undefined);
  await page.screenshot({ path: join(SHOTS, `${phase}-1b-details.png`) });
  console.log('details', await page.locator('[data-testid=background-awake]').innerText({ timeout: 2000 }).catch(() => '(none)'));
  await page.keyboard.press('Escape');

  await page.locator('[data-testid=ai-cancel]').waitFor({ state: 'detached', timeout: TURN_MS + 30_000 });
  await sleep(SETTLE_MS);
  const after = snap('after the turn ended');
  check(after === 0, 'after the turn: nothing held');

  if (KEEP_RUNNING === 'whileOpen') {
    await turn(page, `slow ${TURN_MS}`);
    await sleep(SETTLE_MS);
    check(snap('second turn, before SIGKILL of the app') > 0, 'held again in the second turn');
    const main = app.process().pid!;
    console.log('SIGKILL of our own electron main', main, ours().get(main)?.slice(0, 100));
    process.kill(main, 'SIGKILL');
    await sleep(SETTLE_MS);
    killOurs('SIGKILL');
    await sleep(1500);
    check(snap('after SIGKILL of the app in a turn') === 0, 'after a crash (SIGKILL): nothing held');

    page = await launch();
    await openChat(page);
    await turn(page, `slow ${TURN_MS}`);
    await sleep(SETTLE_MS);
    check(snap('third turn, before closing the window') > 0, 'held in the third turn');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((win) => win.close()));
    await sleep(SETTLE_MS + 2000);
    check(snap('after closing the window in a turn') === 0, 'after closing the app in the middle of a turn: nothing held');

    await app.evaluate(({ app: electronApp }) => electronApp.quit());
    await sleep(SETTLE_MS);
    check(snap('after quitting') === 0, 'after quitting: nothing held');
  } else {
    await turn(page, `slow ${TURN_MS}`);
    await sleep(SETTLE_MS);
    check(snap('second turn, before closing the window') > 0, 'held in the second turn');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((win) => win.close()));
    await sleep(SETTLE_MS + 2000);
    console.log('after closing the window the run continues in its supervisor:');
    const inSupervisor = snap('window closed, turn still running in the supervisor');
    check(inSupervisor > 0, 'window closed mid-turn: the supervisor still holds, as the agent still works');
    await app.evaluate(({ app: electronApp }) => electronApp.quit());
    await sleep(TURN_MS);
    check(snap('after the turn ended in the supervisor and the app quit') === 0, 'turn over: nothing held, app gone');

    page = await launch();
    await openChat(page);
    await turn(page, `slow ${TURN_MS}`);
    await sleep(SETTLE_MS);
    check(snap('turn running again') > 0, 'held in the next turn');
    const supervisor = [...ours()].find(([, command]) => command.includes('run-supervisor.cjs'));
    check(supervisor !== undefined, 'found our own supervisor');
    if (supervisor) {
      console.log('SIGKILL of our own supervisor', supervisor[0], supervisor[1].slice(0, 100));
      process.kill(supervisor[0], 'SIGKILL');
    }
    await sleep(SETTLE_MS);
    const left = holding().filter((block) => block.name === 'caffeinate');
    check(left.length === 0, 'after SIGKILL of the supervisor: its caffeinate is gone');
    await app.evaluate(({ app: electronApp }) => electronApp.quit());
    await sleep(SETTLE_MS);
  }
} catch (error) {
  console.log('ERROR', error);
  failures.push(String(error));
} finally {
  killOurs('SIGTERM');
  await sleep(1500);
  killOurs('SIGKILL');
  console.log('--- evidence');
  console.log(evidence.join('\n'));
  console.log(failures.length ? `FAILED: ${failures.join('; ')}` : 'ALL OK');
  process.exit(failures.length ? 1 : 0);
}
