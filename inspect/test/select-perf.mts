import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel, type Page } from './harness.mts';

const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const OUT = process.env.SHOTS_DIR ?? join(tmpdir(), 'select-perf');
const TAG = process.env.PERF_TAG ?? 'run';
const ROUTE = process.env.ROUTE ?? '/';
const DEVICES = ['desktop', 'tablet', 'phone'];
const TARGETS = (process.env.TARGETS ?? 'h1,p,button,h2,a').split(',');
const ROUNDS = Number(process.env.ROUNDS ?? 3);
const READY_WAIT_MS = 120_000;
const SETTLE_MS = 4000;
const PICK_WAIT_MS = 3000;
const BETWEEN_MS = 400;

const root = process.env.APP_ROOT ?? mkdtempSync(join(tmpdir(), 'select-perf-'));
if (!process.env.APP_ROOT) {
  cpSync(SITE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
}

type Timing = { outline: number | null; bar: number | null; jank?: number };

const frameOf = (page: Page, device: string) => page.locator(`[data-testid=canvas-frame][data-key="${ROUTE}::${device}"]`);

async function armProbe(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __pick: { t0: number; outline: number | null; bar: number | null; before: string; beforeBox: string } };
    const box = () => {
      const el = document.querySelector('[data-testid=pick-outline]');
      return el ? (el as HTMLElement).style.cssText : '';
    };
    const where = () => document.querySelector('[data-testid=selection] .where')?.textContent ?? '';
    const state = { t0: 0, outline: null as number | null, bar: null as number | null, before: where(), beforeBox: box(), jank: 0 };
    w.__pick = state;
    const start = () => {
      state.t0 = performance.now();
      const tick = () => {
        const now = performance.now() - state.t0;
        if (state.outline === null && box() !== '' && box() !== state.beforeBox) {
          state.outline = Math.round(now);
        }
        if (state.bar === null && where() !== '' && where() !== state.before && document.querySelector('[data-testid=properties]')) {
          state.bar = Math.round(now);
        }
        if ((state.outline === null || state.bar === null) && now < 3000) {
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
      let prev = performance.now();
      const gap = () => {
        const now = performance.now();
        state.jank = Math.max(state.jank, now - prev);
        prev = now;
        if (now - state.t0 < 1200) {
          requestAnimationFrame(gap);
        }
      };
      requestAnimationFrame(gap);
    };
    document.addEventListener('pointerdown', start, { capture: true, once: true });
  });
}

async function readProbe(page: Page): Promise<Timing> {
  await page.waitForFunction(() => {
    const p = (window as unknown as { __pick: Timing & { t0: number } }).__pick;
    return performance.now() - p.t0 > 1300 && ((p.outline !== null && p.bar !== null) || performance.now() - p.t0 > 3000);
  }, undefined, { timeout: PICK_WAIT_MS + 2000, polling: 50 }).catch(() => undefined);
  return page.evaluate(() => {
    const p = (window as unknown as { __pick: Required<Timing> }).__pick;
    return { outline: p.outline, bar: p.bar, jank: Math.round(p.jank) };
  });
}

async function clickIn(page: Page, device: string, selector: string): Promise<Timing | null> {
  const inner = frameOf(page, device).locator('iframe').first().contentFrame().locator(selector).first();
  const box = await inner.boundingBox().catch(() => null);
  if (!box) {
    return null;
  }
  await armProbe(page);
  await page.mouse.click(box.x + Math.min(8, box.width / 2), box.y + box.height / 2);
  return readProbe(page);
}

async function clickLayer(page: Page, index: number): Promise<Timing | null> {
  const rows = page.locator('[data-layer]');
  const count = await rows.count();
  if (count === 0) {
    return null;
  }
  await armProbe(page);
  await rows.nth(index % count).click();
  return readProbe(page);
}

const median = (xs: (number | null)[]) => {
  const ok = xs.filter((x): x is number => x !== null).sort((a, b) => a - b);
  return ok.length ? ok[Math.floor(ok.length / 2)] : null;
};
const worst = (xs: (number | null)[]) => (xs.some((x) => x === null) ? null : Math.max(...(xs as number[])));

mkdirSync(OUT, { recursive: true });
const panel = await openPanel(root, DARK, undefined, undefined, { opensOnFlows: true });
const { page } = panel;
await page.setViewportSize({ width: 2200, height: 1100 });
await page.locator('[data-testid=page-row]').first().waitFor({ timeout: READY_WAIT_MS });
await page.locator(`[data-testid=page-row][data-route="${ROUTE}"]`).first().click();
for (const device of DEVICES) {
  await frameOf(page, device).locator('iframe[data-ready=true]').waitFor({ state: 'attached', timeout: READY_WAIT_MS });
}
await page.mouse.move(1200, 600);
await page.keyboard.down('Control');
await page.mouse.wheel(0, Number(process.env.ZOOM_OUT ?? 300));
await page.keyboard.up('Control');
await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(OUT, `${TAG}-ready.png`) });

const IDLE_MS = 4000;
const idleFloor = () =>
  page.evaluate(
    (ms) =>
      new Promise<{ fps: number; worstGap: number }>((resolve) => {
        const t0 = performance.now();
        let prev = t0;
        let frames = 0;
        let worst = 0;
        const step = (now: number) => {
          frames++;
          worst = Math.max(worst, now - prev);
          prev = now;
          now - t0 < ms ? requestAnimationFrame(step) : resolve({ fps: Math.round((frames * 1000) / (now - t0)), worstGap: Math.round(worst) });
        };
        requestAnimationFrame(step);
      }),
    IDLE_MS
  );
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
const busy = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration')?.value ?? 0;
await page.mouse.move(430, 1080);
const IDLE_WINDOWS = Number(process.env.IDLE_WINDOWS ?? 5);
const idleProfile = process.env.PROFILE === 'idle';
if (idleProfile) {
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.start');
}
const windows: { fps: number; worstGap: number; busy: number }[] = [];
for (let i = 0; i < IDLE_WINDOWS; i++) {
  const busyBefore = await busy();
  const one = await idleFloor();
  windows.push({ ...one, busy: Math.round((((await busy()) - busyBefore) * 1000) / (IDLE_MS / 1000)) });
}
if (idleProfile) {
  writeFileSync(join(OUT, `${TAG}-idle.cpuprofile`), JSON.stringify((await cdp.send('Profiler.stop')).profile));
}
const floor = { fps: median(windows.map((w) => w.fps)), worstGap: median(windows.map((w) => w.worstGap)), busy: median(windows.map((w) => w.busy)) };
const profile = process.env.PROFILE === '1';
if (profile) {
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
}
const trace = process.env.TRACE === '1';
if (trace) {
  await page.context().browser()!.startTracing(page, { path: join(OUT, `${TAG}-trace.json`), screenshots: false });
}

const counting = process.env.COUNT === '1';
const countIn = async () => {
  for (const f of page.frames().filter((one) => one !== page.mainFrame())) {
    await f.evaluate(() => {
      const w = window as unknown as { __msgs?: Record<string, number> };
      if (w.__msgs) {
        return;
      }
      w.__msgs = {};
      window.addEventListener('message', (e) => {
        const key = `${e.data?.type}${e.data?.type === 'feega:track' ? `:${String(e.data.slot).split(':')[0]}` : ''}`;
        w.__msgs![key] = (w.__msgs![key] ?? 0) + 1;
      });
    }).catch(() => undefined);
  }
};
const countsOut = async (name: string) => {
  for (const f of page.frames().filter((one) => one !== page.mainFrame())) {
    const msgs = await f.evaluate(() => { const w = window as unknown as { __msgs?: Record<string, number> }; const out = w.__msgs; w.__msgs = {}; return out; }).catch(() => undefined);
    msgs && Object.keys(msgs).length && console.log('COUNT', name, f.url().slice(0, 60), JSON.stringify(msgs));
  }
};
counting && (await countIn());

const results: Record<string, Timing[]> = {};
for (let round = 0; round < ROUNDS; round++) {
  for (const device of DEVICES) {
    for (const target of TARGETS) {
      const timing = await clickIn(page, device, target);
      timing && (results[device] ??= []).push(timing);
      await page.waitForTimeout(BETWEEN_MS);
    }
  }
}
await page.screenshot({ path: join(OUT, `${TAG}-frame-picked.png`) });
counting && (await countsOut('frames'));

await page.locator('[data-testid=layers-tab]').click().catch(() => undefined);
await page.locator('[data-layer]').first().waitFor({ timeout: 10_000 }).catch(() => undefined);
for (let i = 0; i < ROUNDS * TARGETS.length; i++) {
  const timing = await clickLayer(page, i + 1);
  timing && (results.layers ??= []).push(timing);
  await page.waitForTimeout(BETWEEN_MS);
}
await page.screenshot({ path: join(OUT, `${TAG}-layer-picked.png`) });
counting && (await countsOut('layers'));

if (trace) {
  await page.context().browser()!.stopTracing();
}
if (profile) {
  const { profile: cpu } = await cdp.send('Profiler.stop');
  writeFileSync(join(OUT, `${TAG}.cpuprofile`), JSON.stringify(cpu));
}

console.log(`RESULT ${TAG}`);
console.log(`idle floor (median of ${IDLE_WINDOWS} x ${IDLE_MS} ms): ${floor.fps} fps, worst frame gap ${floor.worstGap} ms, main thread busy ${floor.busy} ms/s`);
console.log(['where', 'n', 'outline.median', 'outline.worst', 'bar.median', 'bar.worst', 'jank.median', 'jank.worst'].join('\t'));
for (const [where, list] of Object.entries(results)) {
  console.log([where, list.length, median(list.map((t) => t.outline)), worst(list.map((t) => t.outline)), median(list.map((t) => t.bar)), worst(list.map((t) => t.bar)), median(list.map((t) => t.jank ?? null)), worst(list.map((t) => t.jank ?? null))].join('\t'));
}
if (process.env.RAW) {
  console.log(JSON.stringify(results));
}
await panel.close();
process.exit(0);
