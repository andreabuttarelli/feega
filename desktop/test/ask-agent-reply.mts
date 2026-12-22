process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron, chromium, type Page } from 'playwright';
import { openDesign, skipOnboarding } from '../../npx/test/intro.mjs';

const electronPath: string = createRequire(import.meta.url)('electron');
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const DESKTOP = here('..');
const FAKE = here('../../inspect/src/host/ai/fake-acp-agent.mjs');
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'ask-agent-reply-shots');
const FIXTURE_MODULES = process.env.FIXTURE_MODULES ?? '/Users/andreabuttarelli/Documents/GitHub/dazero/inspect/test/fixtures/node_modules';
const CDP_PORT = Number(process.env.CDP_PORT ?? 9611);
const REPLY = 'Hello';
const REPLY_WAIT_MS = 15_000;
const WAYS_IN = ['[data-testid=ask-agent]', '[data-testid=ask-agent-bar]'];
mkdirSync(SHOTS, { recursive: true });

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'ask-reply-')));
const userData = join(scratch, 'user');
const root = join(scratch, 'site');
const bin = join(scratch, 'bin');
mkdirSync(userData);
mkdirSync(bin);
writeFileSync(join(bin, 'opencode'), `#!/bin/sh\nexec "${process.execPath}" "${FAKE}" "$@" 2>> "${join(scratch, 'agent.log')}"\n`);
chmodSync(join(bin, 'opencode'), 0o755);
cpSync(here('../../inspect/test/fixtures/vite-vanilla'), root, { recursive: true });
symlinkSync(FIXTURE_MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.feega\nvite.config.js.timestamp-*\n');
const identity = { GIT_AUTHOR_NAME: 'Ana Rossi', GIT_AUTHOR_EMAIL: 'ana@example.com', GIT_COMMITTER_NAME: 'Ana Rossi', GIT_COMMITTER_EMAIL: 'ana@example.com' };
const sh = (...args: string[]) => execFileSync('git', args, { cwd: root, env: { ...process.env, ...identity }, encoding: 'utf8' }).trim();
sh('init', '-q', '-b', 'main');
sh('add', '-A');
sh('commit', '-q', '-m', 'Add the site');

const app = await _electron.launch({
  executablePath: electronPath,
  args: [DESKTOP, `--user-data-dir=${userData}`, `--remote-debugging-port=${CDP_PORT}`, root],
  env: { ...process.env, ...identity, FEEGA_HOME: join(scratch, 'home'), FEEGA_RUNS_DIR: join(scratch, 'r'), PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin:/usr/sbin:/sbin` }
});

const until = async (what: string, check: () => Promise<boolean>, ms = 90_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) {
      return;
    }
    await new Promise((done) => setTimeout(done, 200));
  }
  throw new Error(`timed out waiting for ${what}`);
};

type Feega = { openDir: (dir: string) => unknown; state: () => unknown };
const shell = await app.firstWindow();
await shell.waitForTimeout(3000);
await shell.evaluate((dir) => (globalThis as unknown as { feega: Feega }).feega.openDir(dir), root);
await until('the dev server', async () => JSON.stringify(await shell.evaluate(() => (globalThis as unknown as { feega: Feega }).feega.state())).includes('"status":"running"'), 180_000).catch(() => undefined);
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`);
let editor: Page | null = null;
await until('the editor view', async () => {
  editor = browser.contexts().flatMap((context) => context.pages()).find((each) => /^http:\/\/127\.0\.0\.1:\d+\/?$/.test(each.url())) ?? null;

  return editor !== null;
}, 180_000).catch(async (error) => {
  await app.close().catch(() => undefined);
  throw error;
});
const page = editor!;
const CARD = '[data-testid=pages-canvas] [data-key^="/::"] iframe';
const replies = () => page.getByText(REPLY, { exact: true }).count();

try {
  await skipOnboarding(page);
  await page.locator('[data-testid=pages-canvas]').waitFor({ timeout: 120_000 });
  await openDesign(page);
  await skipOnboarding(page);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 3000 }).catch(() => undefined);

  await page.locator('[data-testid=ask-agent-bar]').click();
  await page.locator('[data-testid=ai-agent]').first().click();
  await page.getByText('OpenCode', { exact: true }).first().click();
  await page.waitForTimeout(1500);

  for (const [at, way] of WAYS_IN.entries()) {
    const before = await replies();
    await page.frameLocator(CARD).first().locator('h1').first().click();
    await page.locator(way).waitFor({ timeout: 30_000 });
    await page.locator(way).evaluate((button) => (button as HTMLElement).click());
    const input = page.locator('[data-testid=ai-input]').first();
    await input.waitFor({ timeout: 30_000 });
    await input.fill(`hello ${at}`);
    await input.press('Enter');
    await until(`a reply after ${way}`, async () => (await replies()) > before, REPLY_WAIT_MS).catch(async (error) => {
      await page.screenshot({ path: join(SHOTS, `fail-${at}.png`) });
      console.log('BODY', (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 800), 'LOG', scratch);
      throw error;
    });
    await page.screenshot({ path: join(SHOTS, `way-${at}.png`) });
    assert.equal(await page.locator('[data-testid=ai-chip]').count(), 0, 'the selection chip is gone after sending');
    console.log('ok', way);
  }
  console.log('RESULT ok');
} finally {
  await browser.close().catch(() => undefined);
  await app.close().catch(() => undefined);
}
process.exit(0);
