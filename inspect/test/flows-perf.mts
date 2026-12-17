import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const TAG = process.env.PERF_TAG ?? 'run';
const GESTURE_MS = 3000;
const MIN_CARDS = 8;

const panel = await openPanel(APP);
const { page } = panel;
const cdp = await page.context().newCDPSession(page);

const run = async (throttle: number) => {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  await page.evaluate(() => {
    const w = window as any;
    w.__frames = [];
    w.__long = [];
    w.__shift = 0;
    w.__swaps = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__long.push(e.duration))).observe({ entryTypes: ['longtask'] });
    new PerformanceObserver((l) => l.getEntries().forEach((e: any) => (w.__shift += e.hadRecentInput ? 0 : e.value))).observe({ entryTypes: ['layout-shift'] });
    let last = performance.now();
    const tick = (t: number) => {
      w.__frames.push(t - last);
      last = t;
      w.__raf = requestAnimationFrame(tick);
    };
    w.__raf = requestAnimationFrame(tick);
    new MutationObserver((ms) => ms.forEach((m) => (m.target as HTMLElement).tagName === 'IFRAME' && w.__swaps++)).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class', 'data-ready'] });
  });
  const box = (await page.locator('[data-testid=pages-canvas]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < GESTURE_MS) {
    const zoom = i % 40 >= 20;
    if (zoom) {
      await page.keyboard.down('Control');
    }
    await page.mouse.wheel(0, zoom ? (i % 2 ? -40 : 40) : 60);
    if (zoom) {
      await page.keyboard.up('Control');
    }
    await page.waitForTimeout(16);
    i++;
  }
  await page.waitForTimeout(1500);
  const out = await page.evaluate(() => {
    const w = window as any;
    cancelAnimationFrame(w.__raf);
    const f: number[] = w.__frames.slice(5).sort((a: number, b: number) => a - b);
    const q = (p: number) => f[Math.floor(f.length * p)] ?? 0;
    return {
      frames: f.length,
      frameMsP50: +q(0.5).toFixed(1),
      frameMsP95: +q(0.95).toFixed(1),
      fpsP50: +(1000 / q(0.5)).toFixed(1),
      fpsP95: +(1000 / q(0.95)).toFixed(1),
      longTasks: w.__long.length,
      longMs: Math.round(w.__long.reduce((a: number, b: number) => a + b, 0)),
      layoutShift: +w.__shift.toFixed(4),
      iframeSwaps: w.__swaps,
      iframes: document.querySelectorAll('[data-testid=canvas-frame] iframe').length,
      ready: document.querySelectorAll('[data-testid=canvas-frame] iframe[data-ready=true]').length,
      cards: document.querySelectorAll('[data-testid=canvas-frame]').length
    };
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return out;
};

await page.locator('[data-testid="pages-tab"]').click();
await page.locator('[data-testid="page-row"]').first().waitFor();
const opened = Date.now();
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid="pages-canvas"]').waitFor();
await page.waitForFunction((n) => document.querySelectorAll('[data-testid="canvas-frame"]').length >= n, MIN_CARDS, { timeout: 60_000 });
const firstCardsMs = Date.now() - opened;
await page.locator('[data-testid="canvas-fit"]').click();
await page.waitForFunction(() => document.querySelector('[data-testid="canvas-frame"] iframe[data-ready=true]'), undefined, { timeout: 60_000 });
const firstLiveMs = Date.now() - opened;
await page.waitForTimeout(3000);
const settled = await page.evaluate(() => ({ ready: document.querySelectorAll('iframe[data-ready=true]').length, iframes: document.querySelectorAll('[data-testid=canvas-frame] iframe').length, snaps: document.querySelectorAll('[data-snap=true]').length }));
await page.screenshot({ path: join(SHOTS, `perf-${TAG}-overview.png`) });
const desktop = await run(1);
const throttled = await run(4);
const result = { firstCardsMs, firstLiveMs, settled, desktop, throttled };
writeFileSync(join(SHOTS, `perf-${TAG}.json`), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
process.exit(0);
