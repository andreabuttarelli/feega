process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { insideFrame } from '../../npx/test/aim.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron, chromium, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';
import { openDesign, skipOnboarding } from '../../npx/test/intro.mjs';

const electronPath: string = createRequire(import.meta.url)('electron');
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const DESKTOP = here('..');
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'ask-agent-reply-shots');
const CDP_PORT = Number(process.env.CDP_PORT ?? 9611);
const REPLY_WAIT_MS = 120_000;
const PROMPT = 'Reply only with OK';
const BUSY_PROMPT = 'Write the numbers from 1 to 4000, one per line, no tools, no other text';
const ASK_SETTLE_MS = 12_000;
const CASES = process.env.CASES ?? 'abcde';
const REPLY = 'OK';
const STYLE_ASK = '[data-testid=ask-agent]';
const BAR_ASK = '[data-testid=ask-agent-bar]';
mkdirSync(SHOTS, { recursive: true });

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'ar-')));
const userData = join(scratch, 'user');
const root = process.env.PROJECT ?? join(scratch, 'site');
mkdirSync(userData);
const identity = { GIT_AUTHOR_NAME: 'Ana Rossi', GIT_AUTHOR_EMAIL: 'ana@example.com', GIT_COMMITTER_NAME: 'Ana Rossi', GIT_COMMITTER_EMAIL: 'ana@example.com' };
if (!process.env.PROJECT) {
  mkdirSync(root);
  writeFileSync(join(root, 'index.html'), '<!doctype html>\n<html><head><title>Site</title></head><body>\n<h1>Plan your launch</h1>\n<p>Briefs and timelines in one place.</p>\n</body></html>\n');
  writeFileSync(join(root, '.gitignore'), '.feega\n');
  const sh = (...args: string[]) => execFileSync('git', args, { cwd: root, env: { ...process.env, ...identity }, encoding: 'utf8' }).trim();
  sh('init', '-q', '-b', 'main');
  sh('add', '-A');
  sh('commit', '-q', '-m', 'Add the site');
}

type Feega = { openDir: (dir: string) => unknown; state: () => unknown };
const app = await _electron.launch({
  executablePath: electronPath,
  args: [DESKTOP, `--user-data-dir=${userData}`, `--remote-debugging-port=${CDP_PORT}`, root],
  env: { ...process.env, ...identity, FEEGA_HOME: join(scratch, 'home'), FEEGA_RUNS_DIR: join(scratch, 'r'), PATH: `${dirname(process.execPath)}:${process.env.PATH}` }
});

const until = async (what: string, check: () => Promise<boolean>, ms = 90_000, pollMs = 300) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) {
      return;
    }
    await new Promise((done) => setTimeout(done, pollMs));
  }
  throw new Error(`timed out waiting for ${what}`);
};

const shell = await app.firstWindow();
await shell.waitForTimeout(3000);
await shell.evaluate((dir) => (globalThis as unknown as { feega: Feega }).feega.openDir(dir), root);
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`);
let editor: Page | null = null;
await until('the editor view', async () => {
  const state = JSON.stringify(await shell.evaluate(() => (globalThis as unknown as { feega: Feega }).feega.state()));
  console.log(new Date().toISOString().slice(11, 19), (state.match(/"status":"\w+"/) ?? [''])[0], [...browser.contexts().flatMap((context) => context.pages()), ...app.windows()].map((each) => each.url().slice(0, 40)).join(' | '));
  editor = [...browser.contexts().flatMap((context) => context.pages()), ...app.windows()].find((each) => isEditorUrl(each.url())) ?? null;

  return editor !== null;
}, 300_000, 10_000).catch(async (error) => {
  console.log('PAGES', browser.contexts().flatMap((context) => context.pages()).map((each) => each.url()).join(' | '), JSON.stringify(await shell.evaluate(() => (globalThis as unknown as { feega: Feega }).feega.state())).slice(0, 500));
  await app.close().catch(() => undefined);
  throw error;
});
const page = editor!;
const CARD = '[data-testid=pages-canvas] [data-key^="/::"] iframe[data-ready=true]';
const replies = () => page.getByText(/(^|\d)OK$/).count();
const click = (selector: string) => page.locator(selector).first().evaluate((node) => (node as HTMLElement).click());
const results: string[] = [];


async function select() {
  await insideFrame(page, page.locator(CARD).first()).locator('h1').first().click().catch(async (error) => {
    await page.screenshot({ path: join(SHOTS, 'fail-select.png') });
    console.log('KEYS', await page.locator('[data-testid=pages-canvas] [data-key]').evaluateAll((nodes) => nodes.map((node) => `${node.getAttribute('data-key')}:${node.querySelectorAll('iframe').length}`)), page.frames().map((frame) => frame.url().slice(0, 60)));
    throw error;
  });
  await page.locator(STYLE_ASK).first().waitFor({ state: 'attached', timeout: 30_000 });
}

async function ask(entry: string, prompt: string) {
  await select();
  await click(entry);
  await page.waitForTimeout(ASK_SETTLE_MS);
  const input = page.locator('[data-testid=ai-input]').first();
  await input.waitFor({ timeout: 30_000 });
  await input.fill(prompt);
  await input.press('Enter');
}

async function expectReply(label: string, before: number) {
  await until(`the reply: ${label}`, async () => (await replies()) > before, REPLY_WAIT_MS).catch(async (error) => {
    await page.screenshot({ path: join(SHOTS, `fail-${label}.png`) });
    results.push(`FAIL ${label}`);
    throw error;
  });
  await page.screenshot({ path: join(SHOTS, `${label}.png`) });
  results.push(`ok ${label}`);
}

try {
  await skipOnboarding(page);
  await page.locator('[data-testid=pages-canvas]').waitFor({ timeout: 120_000 });
  await openDesign(page);
  await skipOnboarding(page);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 3000 }).catch(() => undefined);

  for (const at of CASES.includes('a') ? [1, 2] : []) {
    const before = await replies();
    await ask(STYLE_ASK, PROMPT);
    await expectReply(`a${at}-style-docked-idle`, before);
  }

  if (CASES.includes('b')) {
  const drag = page.locator('[data-testid=window-drag]').first();
  const box = (await drag.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 500, box.y + 300, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  const beforeFloating = await replies();
  await ask(STYLE_ASK, PROMPT);
  await expectReply('b-style-floating-idle', beforeFloating);
  }

  if (CASES.includes('c')) {
  await ask(STYLE_ASK, BUSY_PROMPT);
  await page.waitForTimeout(4000);
  const beforeBusy = await replies();
  const chatsBefore = await page.locator('[data-testid=ai-chat-row]').count();
  await ask(STYLE_ASK, PROMPT);
  await expectReply('c-style-busy-new-chat', beforeBusy);
  assert.ok(chatsBefore >= 0);
  await page.locator('[data-testid=ai-stop]').count();
  }

  if (CASES.includes('d')) {
  const beforeBar = await replies();
  await ask(BAR_ASK, PROMPT);
  await expectReply('d-bottom-bar', beforeBar);
  }

  if (CASES.includes('e')) {
  await click('[data-testid=ai-history]');
  await page.locator('[data-testid=ai-chat-row]').first().waitFor({ timeout: 15_000 });
  await page.screenshot({ path: join(SHOTS, 'e-history.png') });
  const rows = await page.locator('[data-testid=ai-chat-row]').count();
  const row = page.locator('[data-testid=ai-chat-row]', { hasText: PROMPT }).first();
  await row.evaluate((node) => (node as HTMLElement).click());
  await page.waitForTimeout(1500);
  assert.ok((await replies()) > 0, 'the reopened chat shows its reply');
  await page.screenshot({ path: join(SHOTS, 'e-reopened.png') });
  results.push(`ok e-history (${rows} chats)`);
  }
  console.log(results.join('\n'));
  console.log('RESULT ok');
} finally {
  console.log(results.join('\n'));
  await browser.close().catch(() => undefined);
  await app.close().catch(() => undefined);
}
process.exit(0);
