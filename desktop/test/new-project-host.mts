process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron, type ElectronApplication, type Page } from 'playwright';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const DESKTOP = here('..');
const electronPath: string = createRequire(import.meta.url)('electron');
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'new-project-host-shots');
const CASE = process.env.CASE ?? 'full';
const NPM_CACHE = process.env.NPM_CACHE ?? join(tmpdir(), 'new-project-host-npm-cache');
const FAKE_AGENT = here('./new-project-agent.mjs');
const REQUEST = 'a dashboard to follow the orders of my bakery';
const LOOK_WAIT_MS = 90_000;
const INSTALL_WAIT_MS = 300_000;
const EDITOR_WAIT_MS = 120_000;
const POLL_MS = 300;
const ADAPTER_FOLDER = '@agentclientprotocol__claude-agent-acp@0.119.0+0.3.354';
const ADAPTER_PACKAGE = '@agentclientprotocol/claude-agent-acp';
const PAPER_PAGE = 'rgb(246, 241, 231)';

mkdirSync(SHOTS, { recursive: true });
mkdirSync(NPM_CACHE, { recursive: true });

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'np-host-')));
const userData = join(scratch, 'user');
const home = join(scratch, 'home');
const docs = join(scratch, 'Documents');
const bin = join(scratch, 'bin');
const adapters = join(scratch, 'adapters');
[userData, home, docs, bin].forEach((dir) => mkdirSync(dir, { recursive: true }));

const withAgent = CASE !== 'agent-missing';
if (withAgent) {
  writeFileSync(join(bin, 'claude'), '#!/bin/sh\necho 2.1.400\n');
  chmodSync(join(bin, 'claude'), 0o755);
  const root = join(adapters, ADAPTER_FOLDER);
  const pkg = join(root, 'node_modules', ADAPTER_PACKAGE);
  mkdirSync(pkg, { recursive: true });
  writeFileSync(join(root, '.feega-ready'), 'full');
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: 'fake', bin: 'fake.mjs' }));
  writeFileSync(join(pkg, 'fake.mjs'), `import ${JSON.stringify(FAKE_AGENT)};\n`);
}
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
mkdirSync(join(home, '.config', 'feega'), { recursive: true });
writeFileSync(join(home, '.config', 'feega', 'onboarding.json'), JSON.stringify({ seen: 'seen' }));

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const until = async (what: string, check: () => Promise<boolean> | boolean, ms: number) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) {
      return;
    }
    await sleep(POLL_MS);
  }
  throw new Error(`timed out waiting for ${what}`);
};

const shot = async (page: Page, name: string) => {
  await page.screenshot({ path: join(SHOTS, `${CASE}-${name}.png`) });
  console.log('shot', name);
};

const app: ElectronApplication = await _electron.launch({
  executablePath: electronPath,
  args: [DESKTOP, `--user-data-dir=${userData}`],
  cwd: scratch,
  env: {
    ...process.env,
    HOME: home,
    FEEGA_HOME: join(home, '.feega'),
    FEEGA_RUNS_DIR: join(scratch, 'runs'),
    FEEGA_ADAPTER_DIR: adapters,
    FEEGA_TELEMETRY: '0',
    DO_NOT_TRACK: '1',
    npm_config_cache: NPM_CACHE,
    ...(CASE === 'offline-install' ? { npm_config_registry: 'http://127.0.0.1:9', npm_config_fetch_retries: '0', npm_config_fetch_retry_mintimeout: '1', npm_config_fetch_retry_maxtimeout: '2' } : {}),
    ...(CASE === 'look-fails' ? { FAKE_NP_FAIL: 'one' } : {}),
    ...(CASE === 'cancel' ? { FAKE_NP_DELAY_MS: '60000' } : {}),
    ...(CASE === 'clean-fails' ? { FAKE_NP_FAIL: 'clean' } : {}),
    SHELL: '',
    PATH: [bin, dirname(process.execPath), '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(delimiter)
  }
});
const appPid = app.process().pid;
app.process().stderr?.on('data', (chunk) => process.env.APP_LOG && process.stdout.write(`[app] ${chunk}`));
app.process().stdout?.on('data', (chunk) => process.env.APP_LOG && process.stdout.write(`[app] ${chunk}`));
console.log('app pid', appPid, 'scratch', scratch);

const cleanup = async () => {
  await Promise.race([app.close().catch(() => undefined), sleep(10_000)]);
  try {
    process.kill(appPid!, 'SIGKILL');
  } catch {}
  rmSync(scratch, { recursive: true, force: true });
};

await app.firstWindow();
const shellOf = () => app.windows().find((page) => page.url().endsWith('renderer/index.html'));
await until('the shell window', () => shellOf() !== undefined, EDITOR_WAIT_MS);
const shell = shellOf()!;
await shell.waitForLoadState('domcontentloaded');
await app.evaluate(({ app: electron }, dir) => electron.setPath('documents', dir), docs);
await shell.evaluate(() => localStorage.setItem('feega.newProjectFlow', '1'));
shell.on('console', (m) => process.env.APP_LOG && console.log('[page]', m.text()));
shell.on('pageerror', (e) => console.log('[pageerror]', e.message));
await shell.reload();
await shell.getByText('new project', { exact: true }).first().click();
await shell.locator('.np-area, .np-connect').first().waitFor();

const projectDir = () => {
  const [name] = readdirSync(docs);

  return name ? join(docs, name) : null;
};

const typeRequest = async () => {
  await shell.locator('.np-area').fill(REQUEST);
  await shell.locator('.np-area').dispatchEvent('input');
  await shell.locator('.np-area').press('Enter');
};

const columnsReady = () => shell.locator('.np-col .np-sample').count();

const run: Record<string, () => Promise<void>> = {
  'agent-missing': async () => {
    await shell.locator('.np-connect').waitFor();
    await shot(shell, '01-no-agent');
    assert.equal(await shell.locator('.np-area').count(), 0);
    assert.equal(projectDir(), null);
  },

  cancel: async () => {
    await typeRequest();
    await shell.locator('.np-agent').first().waitFor();
    await shot(shell, '01-working');
    await shell.getByText('Stop', { exact: true }).click();
    await sleep(1500);
    await shot(shell, '02-stopped');
    assert.equal(projectDir(), null);
  },

  'look-fails': async () => {
    await typeRequest();
    await until('two looks and one failure', async () => (await columnsReady()) >= 2 && (await shell.locator('.np-col.failed').count()) === 1, LOOK_WAIT_MS);
    await shot(shell, '01-one-failed');
    assert.equal(projectDir(), null);
  },

  'clean-fails': async () => {
    await typeRequest();
    await until('three looks', async () => (await columnsReady()) === 3, LOOK_WAIT_MS);
    await shot(shell, '01-clean-fallback');
    assert.equal(await shell.locator('.np-col.failed').count(), 0);
  },

  'offline-install': async () => {
    await typeRequest();
    await until('three looks', async () => (await columnsReady()) === 3, LOOK_WAIT_MS);
    await shell.locator('.np-col').nth(1).click();
    await shell.getByText('Use this look').click();
    await until('the project folder created', () => projectDir() !== null, INSTALL_WAIT_MS);
    await shot(shell, '01-installing');
    await until('the failed project removed', () => projectDir() === null, INSTALL_WAIT_MS);
    assert.equal(app.context().pages().some((page) => /^http:\/\/127\.0\.0\.1/.test(page.url())), false);
    await shot(shell, '01-install-failed');
  },

  full: async () => {
    await typeRequest();
    await shell.locator('.np-agent').first().waitFor();
    await shot(shell, '01-three-agents-working');
    await until('three looks', async () => (await columnsReady()) === 3, LOOK_WAIT_MS);
    await shot(shell, '02-three-looks');
    await shell.locator('.np-col').nth(1).click();
    await shell.locator('.np-desktop').waitFor();
    await shot(shell, '03-one-look-open');
    await shell.getByText('Use this look').first().click();
    await sleep(800);
    await shot(shell, '04-building');

    await until('project on disk with packages installed', () => {
      const dir = projectDir();

      return dir !== null && existsSync(join(dir, 'node_modules', '.package-lock.json'));
    }, INSTALL_WAIT_MS);
    const dir = projectDir()!;
    const sheet = readFileSync(join(dir, 'src/index.css'), 'utf8');
    assert.match(sheet, /--primary: #b4441f;/);
    assert.match(sheet, /--font-display: 'Fraunces', serif;/);
    assert.match(sheet, /--radius: 0\.875rem;/);
    console.log('project written', dir);

    let editor: Page | undefined;
    await until('the editor', () => {
      editor = app.context().pages().find((page) => /^http:\/\/127\.0\.0\.1/.test(page.url()));

      return editor !== undefined;
    }, EDITOR_WAIT_MS);
    const page = editor!;
    await shot(shell, '05-tab-open');
    await until('the first page written by the agent', () => readFileSync(join(dir, 'src/App.tsx'), 'utf8').includes('np-headline'), EDITOR_WAIT_MS);
    await sleep(4000);
    await page.screenshot({ path: join(SHOTS, `${CASE}-06-editor.png`) });
    console.log('frames', await page.locator('[data-testid=canvas-frame]').count());
    console.log('thread', (await page.locator('[data-testid=ai-thread]').innerText().catch(() => 'no thread')).slice(0, 400));
    assert.equal(existsSync(join(dir, '.feega', 'first-request.json')), false);
    const frames = page.locator('[data-testid=canvas-frame] iframe');
    const colour = await frames.first().contentFrame().locator('body').evaluate((body) => getComputedStyle(body).backgroundColor);
    assert.equal(colour, PAPER_PAGE);
    assert.equal(await page.locator('[data-testid=canvas-frame]').count(), 2);
    const undo = page.locator('button[title^="Undo"]:not([disabled]), button[aria-label="Undo"]:not([disabled])').first();
    console.log('undo buttons', await page.locator('button[title^="Undo"], button[aria-label="Undo"]').count());
    await undo.click();
    await until('the page undone', () => !readFileSync(join(dir, 'src/App.tsx'), 'utf8').includes('np-headline'), EDITOR_WAIT_MS);
    await page.screenshot({ path: join(SHOTS, `${CASE}-07-undone.png`) });
  }
};

try {
  await run[CASE]();
  console.log('RESULT ok', CASE);
} catch (error) {
  console.log('RESULT failed', CASE, (error as Error).message);
  await shell.screenshot({ path: join(SHOTS, `${CASE}-failure.png`) }).catch(() => undefined);
  process.exitCode = 1;
} finally {
  await cleanup();
}
