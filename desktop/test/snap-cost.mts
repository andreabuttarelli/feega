import { execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(DESKTOP + '/package.json')('electron');
const project = process.env.PROJECT!;
const WORK = mkdtempSync(join(tmpdir(), 'lf-'));
const SETTLE_MS = 25000;
const IDLE_MS = 10000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const seconds = (text: string) => text.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
const ps = (pid: number) => {
  const [rss, time] = execSync(`ps -o rss=,time= -p ${pid}`).toString().trim().split(/\s+/);

  return { rssMb: Math.round(+rss / 1024), cpuS: seconds(time) };
};

mkdirSync(join(WORK, 'user'), { recursive: true });
writeFileSync(join(WORK, 'user/settings.json'), JSON.stringify({ openDirs: [project], skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
mkdirSync(join(WORK, 'home/.config/feega'), { recursive: true });
writeFileSync(join(WORK, 'home/.config/feega/onboarding.json'), JSON.stringify({ seen: 'seen' }));
const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + join(WORK, 'user'), project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_HOME: join(WORK, 'home'), FEEGA_RUNS_DIR: join(WORK, 'r') } });
try {
  let page: Page | undefined;
  for (let i = 0; i < 240 && !page; i++) {
    page = app.context().pages().find((one) => /^http:\/\/127\.0\.0\.1/.test(one.url()));
    page ?? (await sleep(250));
  }
  await app.context().addInitScript(() => {
    const seen: number[] = [];
    (window as unknown as { __lt: number[] }).__lt = seen;
    new PerformanceObserver((list) => list.getEntries().forEach((entry) => seen.push(Math.round(entry.duration)))).observe({ type: 'longtask', buffered: true });
  });
  process.env.CLONE && (await app.evaluate(({ ipcMain }) => ipcMain.removeHandler('capture-page-snap')));
  await page!.reload();
  await page!.locator('[data-testid=design-mode]').click();
  await page!.locator('[data-testid=layers-section] [role=treeitem]').first().waitFor({ timeout: 90_000 });
  await sleep(SETTLE_MS);
  const appUrl = page!.frames().map((frame) => frame.url()).find((url) => /^http:\/\/127\.0\.0\.1/.test(url) && new URL(url).origin !== new URL(page!.url()).origin && !/hero-demo/.test(url))!;
  const result = await page!.evaluate(async (url) => {
    const stalls: number[] = [];
    new PerformanceObserver((list) => list.getEntries().forEach((e) => stalls.push(Math.round(e.duration)))).observe({ type: 'longtask' });
    const times: number[] = [];
    let height = 0;
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      const snap = await (window as unknown as { feegaDesktop: { snapPage: (a: object) => Promise<{ png: string; height: number } | null> } }).feegaDesktop.snapPage({ url, width: 390, height: 844, scale: 0.5, maxHeight: 15000, messages: [] });
      times.push(Math.round(performance.now() - t0));
      height = snap?.height ?? -1;
    }
    const one = await (window as unknown as { feegaDesktop: { snapPage: (a: object) => Promise<{ png: string } | null> } }).feegaDesktop.snapPage({ url, width: 390, height: 844, scale: 1, maxHeight: 1400, messages: [] });
    return { times, height, editorLongTasksMs: stalls, png: one?.png ?? '' };
  }, appUrl);
  if (process.env.AVATAR) {
    const probe = await app.evaluate(async ({ BrowserWindow }, url) => {
      const win = new BrowserWindow({ show: false, width: 390, height: 844 });
      const logs: string[] = [];
      win.webContents.on('console-message', (_e, level, message) => level >= 2 && logs.push(message.slice(0, 200)));
      await win.loadURL(url);
      await new Promise((done) => setTimeout(done, 6000));
      const html = await win.webContents.executeJavaScript(`document.querySelector('.avatar')?.outerHTML.slice(0, 300)`);
      const png = (await win.webContents.capturePage()).toPNG().toString('base64');
      win.destroy();
      return { html, logs: logs.slice(0, 1), png };
    }, appUrl);
    console.log('AVATAR', JSON.stringify({ ...probe, png: undefined }));
    writeFileSync('/private/tmp/el-run/live6s.png', Buffer.from(probe.png, 'base64'));
  }
  console.log('SNAP', appUrl, JSON.stringify({ ...result, png: undefined }));
  process.env.SNAP_PNG && writeFileSync(process.env.SNAP_PNG, Buffer.from(result.png, 'base64'));
  process.env.SHOT && (await page!.screenshot({ path: process.env.SHOT }));
} finally {
  await app.close().catch(() => undefined);
  rmSync(WORK, { recursive: true, force: true });
}
process.exit(0);
