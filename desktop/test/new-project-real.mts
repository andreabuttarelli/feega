process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import sharp from 'sharp';
import { _electron, type ElectronApplication, type Page } from 'playwright';

const need = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`set ${name}`);
  }

  return value;
};

const DESKTOP = need('DESKTOP_APP');
const ELECTRON = need('ELECTRON_BIN');
const SHOTS = need('SHOTS_DIR');
const REQUEST = need('REQUEST');
const TAG = need('TAG');
const LOOK_AT = Number(process.env.LOOK_AT ?? '1');
const ADAPTERS = need('ADAPTER_DIR');
const NPM_CACHE = need('NPM_CACHE');
const COST_START = Number(need('COST_START'));
const COST_CAP = Number(need('COST_CAP'));
const ENV_FILE = '/Users/andreabuttarelli/Documents/GitHub/dazero/.env';
const CREDITS_URL = 'https://ai-gateway.vercel.sh/v1/credits';
const GATEWAY_URL = 'https://ai-gateway.vercel.sh';
const MODEL = 'anthropic/claude-sonnet-5.6';
const LOOK_WAIT_MS = 240_000;
const INSTALL_WAIT_MS = 300_000;
const EDITOR_WAIT_MS = 240_000;
const AGENT_WAIT_MS = 480_000;
const FIRST_PAGE_WAIT_MS = 90_000;
const POLL_MS = 500;
const COST_POLL_MS = 10_000;
const TIMELINE_EVERY_S = 10;
const BACKDROP = '#1e1e20';

const gatewayKey = (): string => {
  const line = readFileSync(ENV_FILE, 'utf8').split('\n').find((row) => row.startsWith('AI_GATEWAY_API_KEY='));
  if (!line) {
    throw new Error('no gateway key');
  }

  return line.slice('AI_GATEWAY_API_KEY='.length).trim().replace(/^["']|["']$/g, '');
};

const KEY = gatewayKey();

const spent = async (): Promise<number> => {
  const body = (await (await fetch(CREDITS_URL, { headers: { Authorization: `Bearer ${KEY}` } })).json()) as { total_used: string };

  return Number(body.total_used);
};

mkdirSync(SHOTS, { recursive: true });
mkdirSync(NPM_CACHE, { recursive: true });
mkdirSync(ADAPTERS, { recursive: true });

const SCRATCH_ROOT = process.env.NP_SCRATCH ?? join(homedir(), 'Documents', 'feega-try', 'scratch');
mkdirSync(SCRATCH_ROOT, { recursive: true });
const scratch = realpathSync(mkdtempSync(join(SCRATCH_ROOT, 'np-real-')));
const userData = join(scratch, 'user');
const home = join(scratch, 'home');
const docs = join(scratch, 'Documents');
const claudeConfig = join(scratch, 'claude-config');
[userData, home, docs, claudeConfig].forEach((dir) => mkdirSync(dir, { recursive: true }));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
mkdirSync(join(home, '.config', 'feega'), { recursive: true });
writeFileSync(join(home, '.config', 'feega', 'onboarding.json'), JSON.stringify({ seen: 'seen' }));

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const t0 = Date.now();
const seconds = () => Math.round((Date.now() - t0) / 100) / 10;
const report: Record<string, unknown> = { tag: TAG, request: REQUEST, lookAt: LOOK_AT };
const note = (key: string, value: unknown) => {
  report[key] = value;
  console.log('NOTE', key, JSON.stringify(value));
};

const shot = async (page: Page, name: string) => {
  const raw = await page.screenshot();
  await sharp(raw).flatten({ background: BACKDROP }).toFile(join(SHOTS, `${TAG}-${name}.png`));
  console.log('shot', name);
};

const app: ElectronApplication = await _electron.launch({
  executablePath: ELECTRON,
  args: [DESKTOP, `--user-data-dir=${userData}`],
  cwd: scratch,
  env: {
    ...process.env,
    HOME: home,
    CLAUDE_CONFIG_DIR: claudeConfig,
    ANTHROPIC_BASE_URL: GATEWAY_URL,
    ANTHROPIC_AUTH_TOKEN: KEY,
    ANTHROPIC_API_KEY: '',
    ANTHROPIC_MODEL: MODEL,
    ANTHROPIC_DEFAULT_SONNET_MODEL: MODEL,
    ANTHROPIC_DEFAULT_OPUS_MODEL: MODEL,
    ANTHROPIC_DEFAULT_HAIKU_MODEL: MODEL,
    ANTHROPIC_SMALL_FAST_MODEL: MODEL,
    FEEGA_HOME: join(home, '.feega'),
    FEEGA_RUNS_DIR: join(scratch, 'runs'),
    FEEGA_ADAPTER_DIR: ADAPTERS,
    FEEGA_TELEMETRY: '0',
    DO_NOT_TRACK: '1',
    npm_config_cache: NPM_CACHE,
    SHELL: '',
    PATH: [join('/Users/andreabuttarelli', '.local', 'bin'), dirname(process.execPath), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(delimiter)
  }
});
const appPid = app.process().pid;
console.log('app pid', appPid, 'scratch', scratch);

let stopWatch = false;
const watchCost = async () => {
  while (!stopWatch) {
    await sleep(COST_POLL_MS);
    const used = (await spent().catch(() => COST_START)) - COST_START;
    if (used >= COST_CAP) {
      console.log('COST CAP HIT', used);
      report.capHit = used;
      await cleanup();
      console.log('REPORT', JSON.stringify(report));
      process.exit(3);
    }
  }
};

async function cleanup() {
  stopWatch = true;
  await Promise.race([app.close().catch(() => undefined), sleep(10_000)]);
  try {
    process.kill(appPid!, 'SIGKILL');
  } catch {}
  rmSync(scratch, { recursive: true, force: true });
}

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

void watchCost();

try {
  await app.firstWindow();
  const shellOf = () => app.windows().find((page) => page.url().endsWith('renderer/index.html'));
  await until('the shell window', () => shellOf() !== undefined, EDITOR_WAIT_MS);
  const shell = shellOf()!;
  await shell.waitForLoadState('domcontentloaded');
  await app.evaluate(({ app: electron }, dir) => electron.setPath('documents', dir), docs);
  await shell.evaluate(() => localStorage.setItem('feega.newProjectFlow', '1'));
  shell.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await shell.reload();
  await shell.getByText('new project', { exact: true }).first().click();
  await shell.locator('.np-area, .np-connect').first().waitFor();
  note('agentFound', (await shell.locator('.np-connect').count()) === 0);
  await shot(shell, '00-start');

  await shell.locator('.np-area').fill(REQUEST);
  await shell.locator('.np-area').dispatchEvent('input');
  const startedAt = Date.now();
  await shell.locator('.np-area').press('Enter');
  const columns = shell.locator('.np-col .np-sample');
  await until('the first look', async () => (await columns.count()) >= 1, LOOK_WAIT_MS);
  note('secondsToFirstLook', Math.round((Date.now() - startedAt) / 100) / 10);
  await until('three looks or failures', async () => (await columns.count()) + (await shell.locator('.np-col.failed').count()) >= 3, LOOK_WAIT_MS);
  note('secondsToThreeLooks', Math.round((Date.now() - startedAt) / 100) / 10);
  note('looksFailed', await shell.locator('.np-col.failed').count());
  await sleep(1500);
  await shot(shell, '01-three-looks');
  const names = await shell.locator('.np-col').evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).innerText.split('\n').slice(0, 3).join(' | ')));
  note('looks', names);
  const sampleOf = await columns.evaluateAll((nodes) =>
    nodes.map((node) => ({ background: getComputedStyle(node).backgroundColor, font: getComputedStyle(node.querySelector('.s-headline') ?? node).fontFamily.split(',')[0], headline: (node.querySelector('.s-headline') as HTMLElement | null)?.innerText ?? '' }))
  );
  note('samples', sampleOf);

  await shell.locator('.np-col').nth(LOOK_AT).click();
  await shell.locator('.np-desktop').waitFor();
  const chosen = sampleOf[Math.min(LOOK_AT, sampleOf.length - 1)];
  await shot(shell, '02-chosen');
  const pickedAt = Date.now();
  await shell.getByText('Use this look').first().click();

  let editor: Page | undefined;
  await until('the editor', () => {
    editor = app.context().pages().find((page) => /^http:\/\/127\.0\.0\.1/.test(page.url()));

    return editor !== undefined;
  }, INSTALL_WAIT_MS + EDITOR_WAIT_MS);
  note('secondsToEditor', Math.round((Date.now() - pickedAt) / 100) / 10);
  const page = editor!;
  const frames = page.locator('[data-testid=canvas-frame] iframe');
  await until('the desktop frame', async () => (await frames.count()) >= 1, EDITOR_WAIT_MS);
  const frameText = () => frames.first().contentFrame().locator('body').innerText().catch(() => '');
  const shownAt = Date.now();
  await until('the first page in the frame', async () => (await frameText()).trim().length > 0, FIRST_PAGE_WAIT_MS).catch(() => undefined);
  note('secondsFramePainted', Math.round((Date.now() - shownAt) / 100) / 10);
  await sleep(1500);
  await shot(page, '03-editor-first');
  const firstText = await frameText();
  note('firstPageText', firstText.slice(0, 300));
  note('firstPageHeadlineEqualsChosen', chosen.headline !== '' && firstText.toLowerCase().includes(chosen.headline.toLowerCase().slice(0, 24)));
  note('firstPageBackground', await frames.first().contentFrame().locator('body').evaluate((body) => getComputedStyle(body).backgroundColor).catch(() => ''));
  note('chosenBackground', chosen.background);
  note('chatAtFirst', (await page.locator('[data-testid=chat-windows]').innerText().catch(() => '')).slice(0, 400));
  note('requestInChat', (await page.locator('[data-testid=chat-windows]').innerText().catch(() => '')).toLowerCase().includes(REQUEST.toLowerCase().slice(0, 20)));
  note('badgesEarly', /With problems|to fix/.test(await page.locator('body').innerText()));

  const agentStart = Date.now();
  const timeline: [number, number, string][] = [];
  let lastTick = -TIMELINE_EVERY_S;
  await until(
    'the agent to finish',
    async () => {
      const busy = await page.locator('[data-testid=chat-windows] button[aria-label*="Stop" i], [data-testid=chat-windows] [data-state=working]').count().catch(() => 0);
      const text = await page.locator('[data-testid=chat-windows]').innerText().catch(() => '');
      const sinceStart = Math.round((Date.now() - agentStart) / 1000);
      if (sinceStart - lastTick >= TIMELINE_EVERY_S) {
        lastTick = sinceStart;
        timeline.push([sinceStart, busy, text.replace(/\s+/g, ' ').slice(0, 90)]);
      }

      return Date.now() - agentStart > 20_000 && busy === 0 && !/Editing|Thinking|Working|Reading|Running/.test(text.slice(-300));
    },
    AGENT_WAIT_MS
  );
  note('timeline', timeline);
  await sleep(4000);
  note('secondsAgentRan', Math.round((Date.now() - agentStart) / 100) / 10);
  const projectDir = (() => {
    const [name] = readdirSync(docs);

    return name ? join(docs, name) : null;
  })();
  await shot(page, '04-editor-after-agent');
  note('chatAtEnd', (await page.locator('[data-testid=chat-windows]').innerText().catch(() => '')).slice(0, 800));
  note('afterBadges', ((await page.locator('body').innerText()).match(/\d+ to fix|With problems/g) ?? []).join(','));
  note('projectFiles', projectDir ? readdirSync(projectDir).filter((name) => name !== 'node_modules').join(',') : null);
  note('totalSeconds', seconds());
  note('hasFirstRequestFile', projectDir ? existsSync(join(projectDir, '.feega', 'first-request.json')) : null);
} catch (error) {
  report.error = (error as Error).message;
  console.log('ERROR', (error as Error).message);
  const pages = app.context().pages();
  const live = pages.find((page) => /^http:\/\/127\.0\.0\.1/.test(page.url())) ?? pages[0];
  live && (await shot(live, '99-failure').catch(() => undefined));
}

report.costUsd = Math.round(((await spent().catch(() => COST_START)) - COST_START) * 1000) / 1000;
console.log('REPORT', JSON.stringify(report));
await cleanup();
