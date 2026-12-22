import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { _electron, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP!;
const electronPath: string = createRequire(DESKTOP + '/package.json')('electron');
const project = process.env.PROJECT!;
const WORK = mkdtempSync(join(tmpdir(), 'pl-'));
const PAN_MS = 10_000;
const STEP_MS = 16;
const WHEEL_PX = 30;
const SWEEP_MS = 1000;
const SLOW_FRAME_MS = 50;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

mkdirSync(join(WORK, 'user'), { recursive: true });
writeFileSync(join(WORK, 'user/settings.json'), JSON.stringify({ openDirs: [project], skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
mkdirSync(join(WORK, 'home/.config/feega'), { recursive: true });
writeFileSync(join(WORK, 'home/.config/feega/onboarding.json'), JSON.stringify({ seen: 'seen' }));
const app = await _electron.launch({
  executablePath: electronPath,
  args: [DESKTOP, '--user-data-dir=' + join(WORK, 'user'), project],
  env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_HOME: join(WORK, 'home'), FEEGA_RUNS_DIR: join(WORK, 'r') }
});
try {
  let page: Page | undefined;
  for (let i = 0; i < 240 && !page; i++) {
    page = app.context().pages().find((one) => /^http:\/\/127\.0\.0\.1/.test(one.url()));
    page ?? (await sleep(250));
  }
  await page!.evaluate('window.__name = (fn) => fn');
  await page!.locator('[data-testid=design-mode]').click();
  await page!.waitForSelector('[data-testid=pages-canvas] [data-testid=canvas-frame]', { timeout: 60000 });
  await page!.evaluate(() => {
    const w = window as any;
    w.__gaps = [];
    w.__long = [];
    let last = performance.now();
    const tick = (now: number) => {
      w.__gaps.push(now - last);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    new PerformanceObserver((list) => list.getEntries().forEach((entry) => w.__long.push(entry.duration))).observe({ entryTypes: ['longtask'] });
  });
  const box = (await page!.locator('[data-testid=pages-canvas]').boundingBox())!;
  await page!.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const start = Date.now();
  while (Date.now() - start < PAN_MS) {
    const down = Math.floor((Date.now() - start) / SWEEP_MS) % 2 === 0;
    await page!.mouse.wheel(0, down ? WHEEL_PX : -WHEEL_PX);
    await sleep(STEP_MS);
  }
  const result = await page!.evaluate((slow) => {
    const w = window as any;
    const gaps: number[] = [...w.__gaps].sort((a, b) => a - b);
    const long: number[] = w.__long;

    return {
      frames: gaps.length,
      p50: Math.round(gaps[Math.floor(gaps.length * 0.5)]),
      p95: Math.round(gaps[Math.floor(gaps.length * 0.95)]),
      max: Math.round(gaps[gaps.length - 1]),
      slowFrames: gaps.filter((gap) => gap > slow).length,
      longTasks: long.length,
      longMs: Math.round(long.reduce((sum, one) => sum + one, 0)),
      live: document.querySelectorAll('[data-live=true]').length
    };
  }, SLOW_FRAME_MS);
  console.log(JSON.stringify(result));
} finally {
  await app.close().catch(() => undefined);
  rmSync(WORK, { recursive: true, force: true });
}
process.exit(0);
