import { createServer } from 'node:http';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Frame, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(DESKTOP + '/package.json')('electron');
const project = process.env.PROJECT!;
const WORK = mkdtempSync(join(tmpdir(), 'or-'));
const SETTLE_MS = 8000;
const HMR_MS = 15000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const rows: Record<string, unknown> = { mode: process.env.FEEGA_ORIGINS_TOGETHER ? 'off' : 'on' };

const NESTED_PORT_SERVER = createServer((_req, res) => {
  res.setHeader('content-type', 'text/html');
  res.end('<!doctype html><script>parent.postMessage("nested-hello", "*")</script>nested');
});
await new Promise<void>((resolve) => NESTED_PORT_SERVER.listen(0, '127.0.0.1', resolve));
const nestedPort = (NESTED_PORT_SERVER.address() as { port: number }).port;

const PROBE = `<!doctype html><title>rows</title><body><script>
window.__rows = { messages: [] };
addEventListener('message', (e) => window.__rows.messages.push(e.data));
const read = () => { try { return localStorage.getItem('rowsKey'); } catch { return 'blocked'; } };
window.__rows.localBefore = read();
localStorage.setItem('rowsKey', 'kept');
const open = indexedDB.open('rowsDb', 1);
open.onupgradeneeded = () => open.result.createObjectStore('s');
open.onsuccess = () => { const db = open.result; const get = db.transaction('s').objectStore('s').get('k'); get.onsuccess = () => { window.__rows.idbBefore = get.result ?? null; db.transaction('s', 'readwrite').objectStore('s').put('kept', 'k').transaction.oncomplete = () => (window.__rows.idbDone = true); }; };
navigator.mediaDevices.getUserMedia({ audio: true }).then(() => (window.__rows.mic = 'granted'), (e) => (window.__rows.mic = e.name));
const frame = document.createElement('iframe'); frame.src = 'http://127.0.0.1:${nestedPort}/'; document.body.append(frame);
</script>`;

mkdirSync(join(project, 'static'), { recursive: true });
writeFileSync(join(project, 'static/feega-rows.html'), PROBE);
const pagePath = join(project, 'src/routes/+page.svelte');
const pageOriginal = readFileSync(pagePath, 'utf8');
mkdirSync(join(WORK, 'user'), { recursive: true });
writeFileSync(join(WORK, 'user/settings.json'), JSON.stringify({ openDirs: [project], skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
mkdirSync(join(WORK, 'home/.config/feega'), { recursive: true });
writeFileSync(join(WORK, 'home/.config/feega/onboarding.json'), JSON.stringify({ seen: 'seen' }));
const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + join(WORK, 'user'), project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_HOME: join(WORK, 'home'), FEEGA_RUNS_DIR: join(WORK, 'r') } });
const appFrame = (page: Page, ending?: string) => page.frames().find((one) => one !== page.mainFrame() && one.url().startsWith('http://127.0.0.1') && (ending ? one.url().endsWith(ending) : true)) as Frame;

try {
  let page: Page | undefined;
  for (let i = 0; i < 240 && !page; i++) {
    page = app.context().pages().find((one) => /^http:\/\/127\.0\.0\.1/.test(one.url()));
    page ?? (await sleep(250));
  }
  await page!.locator('[data-testid=design-mode]').click();
  await page!.locator('[data-testid=layers-section] [role=treeitem]').first().waitFor({ timeout: 90_000 });
  await sleep(SETTLE_MS);

  await page!.evaluate(() => localStorage.setItem('editorKey', 'kept'));
  const base = new URL(appFrame(page!).url()).origin;
  const readRows = async () => {
    await appFrame(page!).goto(`${base}/feega-rows.html`);
    await sleep(SETTLE_MS);

    return appFrame(page!, '/feega-rows.html').evaluate(() => (window as unknown as { __rows: Record<string, unknown> }).__rows);
  };
  const first = await readRows();
  const second = await readRows();
  rows.appLocalStorageKept = second.localBefore === 'kept';
  rows.appIndexedDbKept = second.idbBefore === 'kept';
  rows.microphoneApp = first.mic;
  rows.nestedFrameOtherPortMessaged = (second.messages as string[]).includes('nested-hello');
  await page!.reload();
  await page!.locator('[data-testid=layers-section] [role=treeitem]').first().waitFor({ timeout: 90_000 });
  rows.editorLocalStorageKept = (await page!.evaluate(() => localStorage.getItem('editorKey'))) === 'kept';
  rows.microphoneEditor = await page!.evaluate(() => navigator.mediaDevices.getUserMedia({ audio: true }).then(() => 'granted', (e) => e.name));

  const shot = await app.evaluate(async ({ webContents }) => {
    const wc = webContents.getAllWebContents().find((one) => /^http:\/\/127\.0\.0\.1/.test(one.getURL()));
    const image = await wc!.capturePage();
    const bitmap = image.toBitmap();
    const distinct = new Set<number>();
    for (let i = 0; i < bitmap.length; i += 4 * 997) {
      distinct.add(bitmap[i] * 65536 + bitmap[i + 1] * 256 + bitmap[i + 2]);
    }

    return { width: image.getSize().width, distinctColours: distinct.size };
  });
  rows.captureHasContent = shot.distinctColours > 20;

  await sleep(SETTLE_MS);
  await page!.locator('[data-testid=design-mode]').click();
  await sleep(3000);
  writeFileSync(pagePath, pageOriginal + '\n<p id="hmr-probe">hmr-marker</p>\n');
  const started = Date.now();
  let seen = false;
  while (!seen && Date.now() - started < HMR_MS) {
    seen = await Promise.all(page!.frames().filter((one) => one !== page!.mainFrame() && one.url().startsWith('http://127.0.0.1')).map((one) => one.evaluate(() => document.body?.innerText.includes('hmr-marker')).catch(() => false))).then((all) => all.some(Boolean));
    seen || (await sleep(500));
  }
  rows.hmrUpdateReachesFrame = seen;
  rows.hmrMs = seen ? Date.now() - started : null;
} finally {
  writeFileSync(pagePath, pageOriginal);
  rmSync(join(project, 'static/feega-rows.html'), { force: true });
  NESTED_PORT_SERVER.close();
  await app.close().catch(() => undefined);
  rmSync(WORK, { recursive: true, force: true });
  console.log(JSON.stringify(rows));
  appendFileSync(process.env.ROWS_OUT ?? join(tmpdir(), 'origin-rows.jsonl'), JSON.stringify(rows) + '\n');
}
process.exit(0);
