import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [site, work, bare] = process.argv.slice(2);
const SITE_PORT = 4801;
const TARGET_PORT = 4802;
const SHOTS = join(process.env.HOME, 'Documents/feega-media/cms-extension');
const EXT = fileURLToPath(new URL('../dist/', import.meta.url));
const TOOL = fileURLToPath(new URL('../dist-tools/local-target.mjs', import.meta.url));
const git = (...a) => execFileSync('git', ['-C', work, ...a]).toString().trim();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(SHOTS, { recursive: true });

const server = spawn('python3', ['-m', 'http.server', String(SITE_PORT), '--bind', '127.0.0.1', '--directory', site], { stdio: 'ignore' });
const target = spawn('node', [TOOL, `--repo=${work}`, `--port=${TARGET_PORT}`, '--push'], { stdio: 'inherit' });
await wait(1500);

const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'feega-ext-')), {
  headless: false,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  viewport: { width: 1200, height: 800 }
});
try {
  const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const origin = `http://127.0.0.1:${SITE_PORT}`;
  await worker.evaluate(
    ([origin, port]) => chrome.storage.local.set({ 'feega-site-editor': { target: `http://127.0.0.1:${port}`, key: '', pairings: { [origin]: { repo: 'local/site', branch: 'main' } } } }),
    [origin, TARGET_PORT]
  );
  const page = await ctx.newPage();
  await page.goto(`${origin}/`);
  await page.screenshot({ path: join(SHOTS, '1-page-before.png') });
  await worker.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({ url: `${url}/*` });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
  }, origin);
  await page.waitForSelector('[data-feega="editable"]');
  await page.screenshot({ path: join(SHOTS, '2-highlighted.png') });
  const counts = await page.evaluate(() => ({ editable: document.querySelectorAll('[data-feega="editable"]').length, locked: document.querySelectorAll('[data-feega="locked"]').length }));
  console.log('counts', counts);

  const heading = page.locator('[data-feega="editable"]', { hasText: 'My awesome blog subtitle' }).first();
  await heading.hover();
  await page.screenshot({ path: join(SHOTS, '3-hover.png') });
  await heading.click();
  await page.keyboard.press('Meta+A');
  await page.keyboard.type('Notes from a very live site');
  await page.screenshot({ path: join(SHOTS, '4-typed-live.png') });
  console.log('live text', await page.locator('[data-feega-span]').first().textContent());

  const before = git('rev-parse', 'HEAD');
  await page.locator('feega-bar button.send').click();
  await page.waitForFunction(() => document.querySelector('feega-bar')?.shadowRoot?.querySelector('.note')?.textContent?.startsWith('Sent'), null, { timeout: 15000 });
  await page.screenshot({ path: join(SHOTS, '5-sent.png') });
  const after = git('rev-parse', 'HEAD');
  console.log('head moved', before !== after, git('log', '-1', '--format=%an|%s|%b'));
  console.log(git('show', '--stat', '--format=', 'HEAD'));
  console.log(git('diff', 'HEAD~1', 'HEAD'));
  console.log('bare has commit', execFileSync('git', ['-C', bare, 'rev-parse', 'HEAD']).toString().trim() === after);

  const locked = page.locator('[data-feega="locked"]').first();
  await locked.hover();
  await locked.click();
  await page.screenshot({ path: join(SHOTS, '6-locked.png') });
  console.log('locked note', await page.evaluate(() => document.querySelector('feega-bar').shadowRoot.querySelector('.note').textContent));

  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
  await popup.setViewportSize({ width: 340, height: 420 });
  await popup.screenshot({ path: join(SHOTS, '7-popup.png') });
} finally {
  await ctx.close();
  server.kill();
  target.kill();
}
