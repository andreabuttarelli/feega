import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, watch, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../src/messages.ts';
import { memoryAccountStore } from '../src/host/account.ts';
import { gitRepo } from '../src/host/git-session/git-cli.ts';
import { gitWorktrees } from '../src/host/agent-runs/git-worktrees.ts';
import { nodeGit } from '../src/host/node-git.ts';
import { AgentCheckout } from '../src/host/agent-runs/checkout.ts';
import { SETTINGS, SettingKey } from '../src/settings.ts';
import { AgentEventKind } from '../src/host/ai/agent-session.ts';
import { inspectSession } from '../src/host/session.ts';
import { publishLocal } from '../src/host/local-bridge/publish.ts';
import { DARK } from './harness.mts';

const CASE = process.argv[2] ?? '1';
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/live-ai');
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const DIST = fileURLToPath(new URL('../dist/webview/', import.meta.url));
const LAUNCHER = fileURLToPath(new URL('../dist/launcher/', import.meta.url));
const PORT = 6100 + Number(CASE);
const TURN_MS = 300_000;
const VIEW_MS = 20_000;
const BUDGET_MS = 1000;
const POLL_MS = 25;
const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev' };
const ENV = { ...process.env, ...IDENTITY, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' };
Object.assign(process.env, { FEEGA_NO_AUTO_SETUP: '1', FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' });
mkdirSync(SHOTS, { recursive: true });

const parent = realpathSync(mkdtempSync(join(tmpdir(), 'live-ai-')));
const root = join(parent, 'site');
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');
const vcs = (...args: string[]) => execFileSync('git', args, { cwd: root, env: ENV, encoding: 'utf8' }).trim();
vcs('init', '-q', '-b', 'main');
vcs('add', '-A');
vcs('commit', '-q', '-m', 'first');

setTimeout(() => (console.log('HARD TIMEOUT'), process.exit(2)), 900_000).unref();
const sent: ViewMessage[] = [];
let page: Page;
let handle: (m: HostMessage) => unknown = () => undefined;
const platform = {
  version: '1',
  launcher: LAUNCHER,
  send: (m: ViewMessage) => {
    sent.push(m);
    m.kind === ToView.AiEvent && process.env.EV && console.log('EV', JSON.stringify(m.event).slice(0, 240));
    (m.kind === ToView.Server || m.kind === ToView.Logs) && process.env.LOG && console.log('MSG', JSON.stringify(m).slice(0, 300));
    void page?.evaluate((msg) => window.postMessage(msg, '*'), m as never).catch(() => undefined);
  },
  receive: (h: typeof handle) => void (handle = h),
  settings: () => ({ ...Object.fromEntries(SETTINGS.map((row) => [row.key, row.fallback])), [SettingKey.AgentCheckout]: CASE === '2' ? AgentCheckout.Worktree : AgentCheckout.Main }),
  stored: () => undefined,
  store: async () => undefined,
  log: (line: string) => process.env.LOG && console.log('log', line),
  confirm: async () => true,
  notify: () => undefined,
  warn: async () => false,
  account: memoryAccountStore(),
  onboarding: { read: async () => 'pending', markSeen: async () => undefined },
  localBridge: publishLocal,
  chatImagesDir: join(parent, 'images'),
  git: (r: string) => nodeGit(r, ENV),
  sessionRepo: (r: string) => gitRepo(r, ENV),
  agentWorktrees: (r: string) => gitWorktrees(r, ENV)
} as never;

const session = inspectSession(platform, root);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (check: () => boolean | Promise<boolean>, ms: number) => {
  const start = Date.now();
  while (!(await check())) {
    if (Date.now() - start > ms) {
      throw new Error('timed out');
    }
    await sleep(POLL_MS);
  }
};

const html = `<!doctype html><html><head><meta charset="utf-8"><style>body{padding:0 20px}</style><link rel="stylesheet" href="/panel.css"><style>${DARK}</style>
<script>window.acquireVsCodeApi = () => ({ postMessage: (m) => window.toHost(m) });</script></head><body class="vscode-dark"><div id="app"></div><script src="/panel.js"></script></body></html>`;
const server = createServer(async (req, res) => {
  const name = (req.url ?? '/').slice(1).replace(/\?.*$/, '');
  if (!name) {
    res.writeHead(200, { 'content-type': 'text/html' }).end(html);
    return;
  }
  res.writeHead(200, { 'content-type': name.endsWith('.css') ? 'text/css' : 'text/javascript' }).end(await readFile(join(DIST, name)).catch(() => ''));
}).listen(PORT);

const browser = await chromium.launch({ headless: process.env.HEADED !== '1' });
page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.exposeFunction('toHost', (m: HostMessage) => (process.env.LOG && /ai-|fix|send/.test(String(m.kind)) && console.log('HOSTMSG', JSON.stringify(m).slice(0, 200)), handle(m)));
await page.goto(`http://127.0.0.1:${PORT}/`);
await page.addStyleTag({ content: '[data-testid=onboarding]{display:none!important}' });

const events = () => sent.flatMap((m) => (m.kind === ToView.AiEvent ? [m] : []));
const answer = setInterval(() => {
  for (const { event } of events()) {
    if (event.kind === AgentEventKind.Permission && !(event as { done?: boolean }).done) {
      (event as { done?: boolean }).done = true;
      void handle({ kind: ToHost.AiAnswer, id: event.id, optionId: event.options.find((o) => o.allows)?.id ?? null } as never);
    }
  }
}, 100);
const chats = () => (sent.flatMap((m) => (m.kind === ToView.AiChats ? [m.chats] : [])).at(-1) ?? []).map((row) => row.id);

const turn = async (text: string) => {
  const before = events().length;
  await handle({ kind: ToHost.AiSend, text, context: null, images: [], chat: chats()[0] } as never);
  return until(() => events().slice(before).some(({ event }) => event.kind === AgentEventKind.Done || event.kind === AgentEventKind.Failed), TURN_MS).then(() => {
    const failed = events().slice(before).find(({ event }) => event.kind === AgentEventKind.Failed);
    assert.equal(failed, undefined, `failed: ${JSON.stringify(failed)}`);
  });
};

const firstWrite = (dir: string, match: (name: string) => boolean) =>
  new Promise<number>((resolve) => {
    mkdirSync(dir, { recursive: true });
    const w = watch(dir, { recursive: true }, (_e, name) => {
      if (name && match(String(name))) {
        w.close();
        resolve(Date.now());
      }
    });
  });

const DEVICES = ['desktop', 'tablet', 'phone'];
const frameOf = (route: string, device: string) => page.locator(`[data-testid=canvas-frame][data-key="${route}::${device}"]`);
const frameCount = (route: string, text: string) => async () => {
  let n = 0;
  for (const device of DEVICES) {
    const body = await frameOf(route, device).locator('iframe.shown').first().contentFrame().locator('body').innerText({ timeout: 500 }).catch(() => '');
    n += body.includes(text) ? 1 : 0;
  }
  return n;
};

const measure = async (label: string, wrote: Promise<number>, seen: () => Promise<boolean>, shot: string) => {
  const at = await wrote;
  const arrived = await until(seen, VIEW_MS).then(() => true, () => false);
  const ms = arrived ? Date.now() - at : -1;
  await sleep(1500);
  await page.screenshot({ path: join(SHOTS, `${shot}.png`) });
  console.log(`RESULT ${label} ${ms}ms`);
  return ms;
};

void session.start();
console.log('STEP page ready');
await page.waitForTimeout(10_000);
await handle({ kind: ToHost.AiStart, agent: 'claude' } as never);
await until(() => chats().length === 1, 120_000);
console.log('STEP chat started');
await sleep(1500);

const GO = 'Do exactly this and nothing else, no exploration, no verification, no extra files. Reply in one word when done. ';
const FLOWS = join(root, '.feega/flows');
const anywhere = (file: RegExp) => firstWrite(root, (n) => file.test(n) && !n.includes('node_modules') && !n.includes('.svelte-kit'));
const text = (selector: string) => async () => (await page.locator(selector).first().innerText({ timeout: 500 }).catch(() => '')) ;
const has = (selector: string, needle: string) => async () => (await page.locator(selector).filter({ hasText: needle }).count().catch(() => 0)) > 0;
const results: string[] = [];
const record = (label: string, ms: number) => results.push(`${label}\t${ms}ms`);

const setup = async () => {
  process.on('unhandledRejection', async () => (await page.screenshot({ path: join(SHOTS, 'setup-failed.png') }).catch(() => undefined), process.exit(1)));
  await page.setViewportSize({ width: 3800, height: 1100 });
  await page.locator('[data-testid=page-row]').first().waitFor({ timeout: 120_000 });
  await page.waitForTimeout(6000);
  await page.locator('[data-testid=page-row]', { hasText: 'about' }).first().click();
  for (const device of DEVICES) {
    await frameOf('/about', device).locator('iframe.shown').waitFor({ state: 'attached', timeout: 240_000 });
  }
  await until(async () => (await frameCount('/about', 'About')()) >= 3, 60_000);
  await page.screenshot({ path: join(SHOTS, 'case-0-before.png') });
};

await setup();

if (CASE === '1') {
  let wrote = anywhere(/about\/\+page\.svelte$/);
  let run = turn(`${GO}In src/routes/about/+page.svelte change the h1 text from About to Changed By AI.`);
  record('case1 heading in place, 3 frames', await measure('case1', wrote, async () => (await frameCount('/about', 'Changed By AI')()) >= 3, 'case1-frames'));
  await run;

  await page.locator('[data-testid=layers] [role=treeitem]', { hasText: 'Main' }).first().locator('.tree-twist').click({ timeout: 5000 }).catch(() => undefined);
  const layerRows = () => page.locator('[data-testid=layers] [role=treeitem]').count();
  const layersBefore = await layerRows();
  const checkRow = '[data-testid=right-checks], :text("to fix")';
  const checksBefore = await text(checkRow)();
  wrote = anywhere(/about\/\+page\.svelte$/);
  run = turn(`${GO}In src/routes/about/+page.svelte, after the h1 add exactly: <section class="agent-hero"><img src="/x.png"></section>`);
  record('layers tree shows new element', await measure('layers', wrote, async () => (await layerRows()) > layersBefore, 'surface-layers'));
  await run;
  const checkSeen = await until(async () => (await text(checkRow)()) !== checksBefore, VIEW_MS).then(() => true, () => false);
  console.log('checks badge', checksBefore, '->', await text(checkRow)(), checkSeen);
  record('checks badge changes (img without alt)', checkSeen ? 0 : -1);
  await page.screenshot({ path: join(SHOTS, 'surface-checks.png') });

  wrote = anywhere(/pricing\/\+page\.svelte$/);
  run = turn(`${GO}Create src/routes/pricing/+page.svelte containing <h1>Pricing</h1>. Create src/routes/shop/[id]/+page.svelte containing <h1>Shop item</h1>. In src/routes/+page.svelte add <a href="/shop/42">a</a> and <a href="/shop/7">b</a> and <a href="/pricing">p</a> right after the first element inside body markup.`);
  record('pages list shows new page', await measure('pages-list', wrote, has('[data-testid=page-row]', 'pricing'), 'surface-pages-list'));
  await page.locator('[data-testid=page-row]', { hasText: 'pricing' }).first().click();
  record('canvas frames show new page', await measure('canvas', Promise.resolve(Date.now()), async () => (await frameCount('/pricing', 'Pricing')()) >= 3, 'surface-canvas'));
  await run;
  await page.locator('[data-testid=page-folder]', { hasText: 'shop' }).first().click({ timeout: 10_000 }).catch(() => undefined);
  await page.locator('[data-testid=page-row]', { hasText: /id/ }).first().click({ timeout: 10_000 }).catch(() => undefined);
  console.log('ROWS', await page.locator('[data-testid=page-row]').allInnerTexts());
  await page.waitForTimeout(3000);
  const chip = page.locator('[data-testid=param-chip]').first();
  const chipShown = await chip.waitFor({ timeout: 10_000 }).then(() => true, () => false);
  chipShown && (await chip.click());
  const slugs = await page.locator('[data-testid=param-item]').evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.path));
  console.log('slug examples', slugs);
  record('top-bar slug examples (dynamic route)', slugs.includes('/shop/42') ? 0 : -1);
  await page.screenshot({ path: join(SHOTS, 'surface-slugs.png') });
  await page.keyboard.press('Escape');

  await page.locator('[data-testid=cms-mode]').click();
  const cmsSeen = await until(has('[data-testid=collection-page]', 'pricing'), VIEW_MS).then(() => true, () => false);
  record('CMS pages list shows new page', cmsSeen ? 0 : -1);
  await page.screenshot({ path: join(SHOTS, 'surface-cms.png') });
  wrote = anywhere(/legal\/\+page\.svelte$/);
  run = turn(`${GO}Create src/routes/legal/+page.svelte containing <h1>Legal</h1>.`);
  record('CMS list live (second page)', await measure('cms-live', wrote, has('[data-testid=collection-page]', 'legal'), 'surface-cms-live'));
  await run;

  await page.locator('[data-testid=design-system-mode]').click();
  await page.waitForTimeout(3000);
  wrote = anywhere(/app\.css$/);
  run = turn(`${GO}Create src/app.css containing :root { --agent-brand: #ff00aa; } and add <script>import '../app.css';</script> at the top of src/routes/+layout.svelte (keep the rest).`);
  record('design system shows new token', await measure('design', wrote, has('[data-testid=design-card]', 'agent-brand'), 'surface-design'));
  await run;

}

if (CASE === '3') {
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=pages-canvas]').waitFor();
  await page.waitForTimeout(3000);
  let wrote = firstWrite(FLOWS, (n) => /agent-signup\.json$/.test(n));
  let run = turn(`${GO}Call the feega_flow_save tool once with name "Agent signup", start "/", viewport {"w":1280,"h":800}, steps [{"url":"/","kind":"click","label":"Click 'about'","name":"about"},{"url":"/about","kind":"navigate","label":"Go to /about"}].`);
  record('case3 flow via feega_flow_save', await measure('flow-save', wrote, has('[data-testid=flow-row]', 'Agent signup'), 'case3-flow-save'));
  await run;
  await page.waitForTimeout(4000);
  await page.screenshot({ path: join(SHOTS, 'case3-flow-pictures.png') });

  wrote = firstWrite(FLOWS, (n) => /agent-signup\.json$/.test(n));
  run = turn(`${GO}Edit .feega/flows/agent-signup.json directly with a file edit: change only the name value from "Agent signup" to "Agent renamed".`);
  record('case4 flow file edited directly', await measure('flow-edit', wrote, has('[data-testid=flow-row]', 'Agent renamed'), 'case4-flow-edit'));
  await run;
}

if (CASE === '2') {
  const run = turn(`${GO}In src/routes/about/+page.svelte change the h1 text from About to Changed By AI.`);
  await until(() => sent.some((m) => m.kind === ToView.AgentRuns && m.runs.some((r) => r.status === 'review')), TURN_MS);
  const [runRow] = sent.flatMap((m) => (m.kind === ToView.AgentRuns ? [m.runs] : [])).at(-1)!;
  const approved = Promise.resolve(Date.now());
  await handle({ kind: ToHost.AgentRunApprove, id: runRow.id } as never);
  record('case2 worktree approved', await measure('case2', approved, async () => (await frameCount('/about', 'Changed By AI')()) >= 3, 'case2-after'));
  await run;
}

console.log('TABLE');
results.forEach((line) => console.log(`TABLE ${line}`));
const slow = results.filter((line) => Number(line.split('\t')[1].replace('ms', '')) < 0 || Number(line.split('\t')[1].replace('ms', '')) > BUDGET_MS);
slow.length && console.log('OVER BUDGET', slow);
process.exitCode = slow.length ? 1 : 0;
await clearAndExit();

async function clearAndExit() {
  clearInterval(answer);
  await browser.close();
  server.close();
  await session.stop();
  process.exit(process.exitCode ?? 0);
}
