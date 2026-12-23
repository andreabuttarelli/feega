process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { basename, delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { _electron, type ElectronApplication, type Page } from 'playwright';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const DESKTOP = process.env.DESKTOP_APP ?? here('..');
const electronPath: string = process.env.ELECTRON_BIN ?? createRequire(import.meta.url)('electron');
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'new-project-host-shots');
const CASE = process.env.CASE ?? 'full';
const SCRATCH_ROOT = process.env.NP_SCRATCH ?? join(homedir(), 'Documents', 'feega-try', 'scratch');
const NPM_CACHE = process.env.NPM_CACHE ?? join(tmpdir(), 'new-project-host-npm-cache');
const FAKE_AGENT = here('./new-project-agent.mjs');
const REQUEST = 'a dashboard to follow the orders of my bakery';
const SITE_REQUEST = 'a site for my yoga studio with class times and booking';
const LOOK_WAIT_MS = 90_000;
const INSTALL_WAIT_MS = 300_000;
const EDITOR_WAIT_MS = 120_000;
const SAMPLE_HEADLINE = 'Orders, baked and counted.';
const CHECKS_SETTLE_MS = 10_000;
const AGENT_HOLD_MS = 25_000;
const FRAMES_WAIT_MS = 60_000;
const CHAT_WAIT_MS = 20_000;
const POLL_MS = 300;
const ADAPTER_FOLDER = '@agentclientprotocol__claude-agent-acp@0.119.0+0.3.354';
const ADAPTER_PACKAGE = '@agentclientprotocol/claude-agent-acp';
const SAMPLE_BACKGROUNDS = ['rgb(255, 255, 255)', 'rgb(246, 241, 231)', 'rgb(12, 13, 18)'];
const SAMPLE_FONTS = ['Geist', 'Fraunces', 'Syne'];
const PAPER_PAGE = 'rgb(246, 241, 231)';

mkdirSync(SHOTS, { recursive: true });
mkdirSync(NPM_CACHE, { recursive: true });

mkdirSync(SCRATCH_ROOT, { recursive: true });
const scratch = realpathSync(mkdtempSync(join(SCRATCH_ROOT, 'np-host-')));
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
  if (CASE === 'install-fails') {
    writeFileSync(join(bin, 'npm'), `#!/bin/sh\ncase "$1" in install|i|ci) echo "npm error install refused" >&2; exit 1;; esac\nexec "${join(dirname(process.execPath), 'npm')}" "$@"\n`);
    chmodSync(join(bin, 'npm'), 0o755);
  }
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

const DESKTOP_BACKDROP = '#1e1e20';
const SAMPLE_SIDE = 240;
const CHANNEL_STEP = 24;
const MIN_DIFFERENT_SHARE = 0.12;

const shot = async (page: Page, name: string) => {
  const raw = await page.screenshot();
  await sharp(raw).flatten({ background: DESKTOP_BACKDROP }).toFile(join(SHOTS, `${CASE}-${name}.png`));
  console.log('shot', name);
};

const pixelsOf = async (png: Buffer) => sharp(png).flatten({ background: DESKTOP_BACKDROP }).resize(SAMPLE_SIDE, SAMPLE_SIDE, { fit: 'fill' }).raw().toBuffer();

const differentShare = (a: Buffer, b: Buffer) => {
  let different = 0;
  for (let at = 0; at < a.length; at += 3) {
    different += [0, 1, 2].some((channel) => Math.abs(a[at + channel] - b[at + channel]) > CHANNEL_STEP) ? 1 : 0;
  }

  return different / (a.length / 3);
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
    ...(CASE === 'look-fails' ? { FAKE_NP_FAIL: 'one' } : {}),
    ...(CASE === 'cancel' ? { FAKE_NP_DELAY_MS: '60000' } : {}),
    ...(CASE === 'full' ? { FAKE_NP_BUILD_DELAY_MS: String(AGENT_HOLD_MS) } : {}),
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

  'install-fails': async () => {
    await typeRequest();
    await until('three looks', async () => (await columnsReady()) === 3, LOOK_WAIT_MS);
    await shell.locator('.np-col').nth(1).click();
    await shell.getByText('Use this look').click();
    await shell.getByText(/could not make bakery/i).waitFor({ timeout: INSTALL_WAIT_MS });
    assert.equal(projectDir(), null);
    assert.equal(app.context().pages().some((page) => /^http:\/\/127\.0\.0\.1/.test(page.url())), false);
    await shell.getByRole('button', { name: 'Try again' }).waitFor();
    await shell.getByRole('button', { name: 'Change the name or folder' }).waitFor();
    await shot(shell, '01-install-failed');
  },

  site: async () => {
    await shell.locator('.np-area').fill(SITE_REQUEST);
    await shell.locator('.np-area').dispatchEvent('input');
    await shell.locator('.np-area').press('Enter');
    await until('three looks', async () => (await columnsReady()) === 3, LOOK_WAIT_MS);
    await shell.locator('.np-col').nth(1).click();
    await shell.getByText('Use this look').first().click();
    let editor: Page | undefined;
    await until('the editor', () => {
      editor = app.context().pages().find((page) => /^http:\/\/127\.0\.0\.1/.test(page.url()));

      return editor !== undefined;
    }, INSTALL_WAIT_MS + EDITOR_WAIT_MS);
    const frames = editor!.locator('[data-testid=canvas-frame] iframe');
    const painted = async () => ((await frames.first().contentFrame().locator('body').innerText().catch(() => '')).trim().length > 0);
    await until('the first page painted in the desktop frame', painted, FRAMES_WAIT_MS);
    await shot(editor!, '01-site-first-page');
  },

  full: async () => {
    await typeRequest();
    await shell.locator('.np-agent').first().waitFor();
    await shot(shell, '01-three-agents-working');
    await until('three looks', async () => (await columnsReady()) === 3, LOOK_WAIT_MS);
    await shot(shell, '02-three-looks');
    const looksSeen = await shell.locator('.np-col .np-sample').evaluateAll((nodes) =>
      nodes.map((node) => ({ background: getComputedStyle(node).backgroundColor, font: getComputedStyle(node.querySelector('.s-headline')!).fontFamily }))
    );
    console.log('samples', JSON.stringify(looksSeen));
    assert.deepEqual(looksSeen.map((seen) => seen.background), SAMPLE_BACKGROUNDS);
    assert.deepEqual(looksSeen.map((seen) => seen.font.split(',')[0].replace(/['"]/g, '')), SAMPLE_FONTS);
    const samples = shell.locator('.np-col .np-sample');
    const pictures = await Promise.all([0, 1, 2].map(async (at) => pixelsOf(await samples.nth(at).screenshot())));
    const shares = [differentShare(pictures[0], pictures[1]), differentShare(pictures[0], pictures[2]), differentShare(pictures[1], pictures[2])];
    console.log('different share', JSON.stringify(shares));
    shares.forEach((share) => assert.ok(share >= MIN_DIFFERENT_SHARE, `two samples look alike: ${share}`));
    const composed = await samples.evaluateAll((nodes) => nodes.map((node) => [...node.classList].find((name) => name.startsWith('c-'))));
    assert.equal(new Set(composed).size, 3);
    assert.doesNotMatch(await shell.locator('.np-cols, .np-col').first().evaluate((node) => node.parentElement!.innerText), /Alpha|Beta|Gamma/);
    await shell.locator('.np-col').nth(1).click();
    await shell.locator('.np-desktop').waitFor();
    const previewBars = await shell.locator('.np-desktop .s-bars i').first().evaluate((bar) => getComputedStyle(bar).backgroundColor);
    const previewTable = await shell.locator('.np-desktop .s-table').first().isVisible();
    await shot(shell, '03-one-look-open');
    await shell.getByText('Use this look').first().click();
    await sleep(800);
    await shot(shell, '04-building');

    await until('project on disk with packages installed', () => {
      const dir = projectDir();

      return dir !== null && existsSync(join(dir, 'node_modules', '.package-lock.json'));
    }, INSTALL_WAIT_MS);
    const dir = projectDir()!;
    assert.equal(basename(dir), 'bakery');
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
    const chosenFrames = page.locator('[data-testid=canvas-frame] iframe');
    await until('both frames showing the chosen sample', async () => {
      const count = await chosenFrames.count();
      const texts = await Promise.all([...Array(count).keys()].map((at) => chosenFrames.nth(at).contentFrame().locator('body').innerText().catch(() => '')));

      return count === 2 && texts.every((text) => text.includes(SAMPLE_HEADLINE));
    }, FRAMES_WAIT_MS);
    assert.equal(await chosenFrames.first().contentFrame().locator('body').evaluate((body) => getComputedStyle(body).backgroundColor), PAPER_PAGE);
    assert.equal(await chosenFrames.first().contentFrame().locator('.pg-bar').first().evaluate((bar) => getComputedStyle(bar).backgroundColor), previewBars);
    assert.equal(await chosenFrames.first().contentFrame().locator('.pg-table').first().isVisible(), previewTable);
    assert.equal(await chosenFrames.first().contentFrame().locator('h1').evaluate((h1) => getComputedStyle(h1).fontFamily.split(',')[0].replace(/['"]/g, '')), 'Fraunces');
    assert.equal(existsSync(join(dir, 'src/App.tsx')) && readFileSync(join(dir, 'src/App.tsx'), 'utf8').includes('np-headline'), false);
    const sampleText = await chosenFrames.first().contentFrame().locator('body').innerText();
    ['Orders', 'Menu', 'Reports', '48 orders', 'Last 7 days', 'New order'].forEach((word) => assert.match(sampleText, new RegExp(word)));
    await until('the request at the top of the chat', async () => (await page.locator('[data-testid=chat-windows]').innerText()).includes('orders of my bakery'), CHAT_WAIT_MS);
    await shot(page, '05b-chosen');
    const early = await page.locator('body').innerText();
    assert.doesNotMatch(early, /With problems|(?:[2-9]|\d\d) to fix|from AGENTS\.md/);
    await until('the first page written by the agent', () => readFileSync(join(dir, 'src/App.tsx'), 'utf8').includes('np-headline'), EDITOR_WAIT_MS);
    const frames = page.locator('[data-testid=canvas-frame] iframe');
    await until('both frames showing the finished page', async () => {
      const count = await frames.count();
      const shown = await Promise.all([...Array(count).keys()].map((at) => frames.nth(at).contentFrame().locator('[data-testid=np-headline]').count().catch(() => 0)));

      return count === 2 && shown.every((found) => found > 0);
    }, FRAMES_WAIT_MS).catch(async (error) => {
      await shot(page, '06-frames-stuck');
      throw error;
    });
    await sleep(CHECKS_SETTLE_MS);
    await shot(page, '06-editor');
    assert.doesNotMatch(await page.locator('body').innerText(), /With problems|(?:[2-9]|\d\d) to fix/);
    let thread = '';
    await until('the chat shows the request and next step', async () => (thread = await page.locator('[data-testid=chat-windows]').innerText()).includes('Next:') && thread.includes('orders of my bakery'), EDITOR_WAIT_MS);
    assert.equal(await page.locator('[data-testid=overlay-role]').first().isVisible().catch(() => false), false);
    console.log('thread', thread.slice(0, 500));
    assert.match(thread, /dashboard to follow the orders of my bakery/);
    assert.match(thread, /Next:/);
    const everything = await page.locator('body').innerText();
    assert.doesNotMatch(everything, /I'm Feego|What do you want to do first/);
    assert.equal(existsSync(join(dir, '.feega', 'first-request.json')), false);
    await page.reload();
    await until('the thread back after a reload', async () => (thread = await page.locator('[data-testid=chat-windows]').innerText()).includes('orders of my bakery'), CHAT_WAIT_MS);
    const colour = await frames.first().contentFrame().locator('body').evaluate((body) => getComputedStyle(body).backgroundColor);
    assert.equal(colour, PAPER_PAGE);
    assert.equal(await page.locator('[data-testid=canvas-frame]').count(), 2);
    const undo = page.locator('button[title^="Undo"]:not([disabled]), button[aria-label="Undo"]:not([disabled])').first();
    console.log('undo buttons', await page.locator('button[title^="Undo"], button[aria-label="Undo"]').count());
    await undo.click();
    await until('the page undone', () => !readFileSync(join(dir, 'src/App.tsx'), 'utf8').includes('np-headline'), EDITOR_WAIT_MS);
    await shot(page, '07-undone');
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
