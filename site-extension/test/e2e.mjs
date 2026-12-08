import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [site, work, bare, branch = 'complete'] = process.argv.slice(2);
const SITE_PORT = 4801;
const TARGET_PORT = 4802;
const SHOTS = join(process.env.HOME, 'Documents/feega-media/cms-extension');
const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const EXT = join(mkdtempSync(join(tmpdir(), 'feega-extcopy-')), 'ext');
cpSync(DIST, EXT, { recursive: true });
const SITE_HOST = process.env.SITE_HOST ?? '127.0.0.1';
const GITHUB_REPO = process.env.GITHUB_REPO ?? '';
const manifestPath = join(EXT, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
manifest.host_permissions.push(`http://${SITE_HOST}/*`);
writeFileSync(manifestPath, JSON.stringify(manifest));
const TOOL = fileURLToPath(new URL('../dist-tools/local-target.mjs', import.meta.url));
const git = (...a) => execFileSync('git', ['-C', work, ...a]).toString().trim();
const ghJson = (path) => JSON.parse(execFileSync('gh', ['api', path]).toString());
const headOf = () => (GITHUB_REPO ? ghJson(`repos/${GITHUB_REPO}/commits/${branch}`).sha : git('rev-parse', 'HEAD'));
const changedFiles = () => (GITHUB_REPO ? ghJson(`repos/${GITHUB_REPO}/commits/${branch}`).files.map((f) => f.filename) : git('show', '--name-only', '--format=', 'HEAD').split('\n'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const noteOf = (page) => page.evaluate(() => document.querySelector('feega-bar').shadowRoot.querySelector('.note').textContent);
mkdirSync(SHOTS, { recursive: true });
const failures = [];
const check = (name, ok) => {
  console.log(ok ? 'PASS' : 'FAIL', name);
  if (!ok) failures.push(name);
};

const server = spawn('python3', ['-m', 'http.server', String(SITE_PORT), '--bind', '127.0.0.1', '--directory', site], { stdio: 'ignore' });
const target = spawn('node', [TOOL, ...(GITHUB_REPO ? ['--github'] : [`--repo=${work}`, '--push']), `--port=${TARGET_PORT}`], { stdio: 'inherit', env: { ...process.env, ...(GITHUB_REPO ? { GH_TOKEN: execFileSync('gh', ['auth', 'token']).toString().trim() } : {}) } });
await wait(1500);

const videoDir = mkdtempSync(join(tmpdir(), 'feega-video-'));
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'feega-ext-')), {
  headless: false,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  viewport: { width: 1200, height: 800 },
  recordVideo: { dir: videoDir, size: { width: 1200, height: 800 } }
});
try {
  const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const extId = new URL(worker.url()).host;
  const origin = `http://${SITE_HOST}:${SITE_PORT}`;
  await worker.evaluate((port) => chrome.storage.local.set({ 'feega-site-editor': { target: `http://127.0.0.1:${port}`, key: '', pairings: {} } }), TARGET_PORT);

  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup.setViewportSize({ width: 340, height: 460 });
  await popup.screenshot({ path: join(SHOTS, '7a-popup-signed-out.png') });
  await popup.click('#sign-in');
  await popup.waitForSelector('#signed-in:not([hidden])', { timeout: 20000 });
  check('sign in through the login window', (await popup.textContent('#email')) === 'ada@local.test');
  await popup.screenshot({ path: join(SHOTS, '7b-popup-signed-in.png') });

  const unpaired = await popup.evaluate(([origin]) => chrome.runtime.sendMessage({ ask: 'sources' }).then(() => null), [origin]).catch(() => null);
  const paired = await popup.evaluate(([origin, repo, branch]) => chrome.runtime.sendMessage({ ask: 'pair', origin, repo, branch }), [origin, GITHUB_REPO || 'local/site', branch]);
  check('pairing registered', paired.ok === true);
  const listed = await popup.evaluate((origin) => chrome.runtime.sendMessage({ ask: 'pairing', origin }), origin);
  check('pairing listed for the origin', listed.pairing?.repo === (GITHUB_REPO || 'local/site'));
  await popup.close();

  const page = await ctx.newPage();
  await page.goto(`${origin}/`);
  await page.screenshot({ path: join(SHOTS, '1-page-before.png') });
  await worker.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({ url: `${url}/*` });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
  }, origin);
  await page.waitForSelector('[data-feega="editable"]');
  await page.screenshot({ path: join(SHOTS, '2-highlighted.png') });
  const counts = await page.evaluate(() => ({ editable: document.querySelectorAll('[data-feega="editable"]').length, shared: document.querySelectorAll('[data-feega="shared"]').length, locked: document.querySelectorAll('[data-feega="locked"]').length }));
  console.log('counts', counts);
  check('repeated nav texts are offered as shared', counts.shared >= 6);

  const nav = page.locator('header [data-feega="shared"]', { hasText: 'Blog' }).first();
  await nav.hover();
  await page.screenshot({ path: join(SHOTS, '3-hover-shared.png') });
  await nav.click();
  await page.waitForTimeout(300);
  check('shared click says it edits all places', /all 2 places/.test(await noteOf(page)));
  await page.keyboard.press('Meta+A');
  await page.keyboard.type('Journal');
  await page.waitForTimeout(200);
  const names = await page.evaluate(() => [...document.querySelectorAll('a')].map((a) => a.textContent.trim()).filter((t) => t === 'Journal').length);
  check('the other place updates live', names === 2);
  await page.screenshot({ path: join(SHOTS, '4-typed-live-everywhere.png') });

  await page.evaluate(() => {
    const originals = new Map([...document.querySelectorAll('a')].filter((a) => a.textContent.trim() === 'Journal').map((a) => [a, a.parentElement]));
    window.__rerender = setInterval(() => originals.forEach((parent) => parent.querySelectorAll('a').forEach((a) => { if (a.textContent.trim() === 'Journal') a.firstChild && (a.firstChild.data = 'Blog'); })), 100);
  });
  await page.waitForTimeout(600);
  const survived = await page.evaluate(() => [...document.querySelectorAll('a')].filter((a) => a.textContent.trim() === 'Journal').length);
  check('drafts survive a framework resetting the text', survived === 2);
  await page.evaluate(() => clearInterval(window.__rerender));

  const before = headOf();
  await page.locator('feega-bar button.send').click();
  await page.waitForFunction(() => document.querySelector('feega-bar')?.shadowRoot?.querySelector('.note')?.textContent?.startsWith('Sent'), null, { timeout: 15000 });
  await page.screenshot({ path: join(SHOTS, '5-sent.png') });
  const after = headOf();
  const files = changedFiles();
  check('one commit moved the branch', before !== after);
  check('the commit changed the nav and the footer', files.length === 2 && files.every((f) => /Navigation|Footer/.test(f)));
  if (!GITHUB_REPO) {
    console.log(git('diff', 'HEAD~1', 'HEAD'));
    check('bare repo has the commit', execFileSync('git', ['-C', bare, 'rev-parse', 'HEAD']).toString().trim() === after);
  } else {
    console.log('commit', `https://github.com/${GITHUB_REPO}/commit/${after}`);
  }

  const locked = page.locator('[data-feega="locked"]').first();
  await locked.hover();
  await locked.click();
  await page.screenshot({ path: join(SHOTS, '6-locked.png') });
  check('locked text explains why', /plain text/.test(await noteOf(page)));
} finally {
  await ctx.close();
  server.kill();
  target.kill();
}
for (const file of readdirSync(videoDir)) {
  renameSync(join(videoDir, file), join(SHOTS, `flow-${file}`));
}
console.log(failures.length ? `FAILED: ${failures.join(', ')}` : 'ALL PASSED');
process.exit(failures.length ? 1 : 0);
