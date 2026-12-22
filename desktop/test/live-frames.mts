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
const SETTLE_MS = 15000;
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
  await page!.locator('[data-testid=design-mode]').click();
  await page!.locator('[data-testid=layers-section] [role=treeitem]').first().waitFor({ timeout: 90_000 });
  await sleep(SETTLE_MS);
  const frames = await page!.evaluate(() => ({ cards: document.querySelectorAll('[data-testid=pages-canvas] [data-testid=canvas-frame]').length, live: document.querySelectorAll('[data-testid=pages-canvas] [data-testid=canvas-frame][data-live=true]').length, iframes: document.querySelectorAll('[data-testid=pages-canvas] iframe').length, shown: document.querySelectorAll('[data-testid=pages-canvas] iframe.shown').length }));
  const liveAfterHover = async () => {
    const phone = page!.locator('[data-testid=pages-canvas] [data-testid=canvas-frame]').nth(1);
    const box = (await phone.boundingBox())!;
    await page!.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 });
    await sleep(800);

    return page!.locator('[data-testid=pages-canvas] [data-testid=canvas-frame][data-live=true]').count();
  };
  console.log('live frames after hovering the phone for 800 ms', await liveAfterHover());
  process.env.SHOT && (await page!.screenshot({ path: process.env.SHOT }));
  const pids = await app.evaluate(({ webContents }) => [...new Set(webContents.getAllWebContents().flatMap((wc) => wc.mainFrame.framesInSubtree.filter((f) => /^http:\/\/127\.0\.0\.1/.test(f.url)).map((f) => f.osProcessId)))]);
  const before = pids.map(ps);
  await sleep(IDLE_MS);
  const after = pids.map(ps);
  console.log(JSON.stringify({ frames, pids, rssMb: after.map((one) => one.rssMb), idleCpuPct: after.map((one, i) => +(((one.cpuS - before[i].cpuS) / (IDLE_MS / 1000)) * 100).toFixed(1)) }));
} finally {
  await app.close().catch(() => undefined);
  rmSync(WORK, { recursive: true, force: true });
}
process.exit(0);
