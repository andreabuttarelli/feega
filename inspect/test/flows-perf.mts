import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const TAG = process.env.PERF_TAG ?? 'run';
const MIN_CARDS = Number(process.env.MIN_CARDS ?? 8);
const GESTURE_MS = 3000;
const SWAP_WINDOW_MS = 400;

type Frame = { data: string; ts: number };

const panel = await openPanel(APP);
const { page } = panel;
const cdp = await page.context().newCDPSession(page);

const frames: Frame[] = [];
cdp.on('Page.screencastFrame', (event) => {
  frames.push({ data: event.data, ts: event.metadata.timestamp! });
  void cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }).catch(() => undefined);
});

const heavy: { name: string; ms: number }[] = [];
const heavySummary = () => {
  const by = new Map<string, { n: number; ms: number }>();
  heavy.forEach((h) => by.set(h.name, { n: (by.get(h.name)?.n ?? 0) + 1, ms: (by.get(h.name)?.ms ?? 0) + h.ms }));

  return [...by.entries()].sort((a, b) => b[1].ms - a[1].ms).slice(0, 12).map(([name, v]) => ({ name, ...v }));
};

const trace = async (work: () => Promise<void>) => {
  const events: { name: string; ts: number }[] = [];
  heavy.length = 0;
  cdp.on('Tracing.dataCollected', (chunk) =>
    chunk.value.forEach((e: { name: string; ts: number; ph: string; dur?: number; args?: { data?: { url?: string; functionName?: string; type?: string } } }) => {
      if (e.name === 'DrawFrame') {
        events.push({ name: e.name, ts: e.ts });
      }
      if (e.ph === 'X' && (e.dur ?? 0) >= 20000 && e.name !== 'RunTask' && e.name !== 'ThreadControllerImpl::RunTask') {
        heavy.push({ name: `${e.name} ${e.args?.data?.functionName ?? e.args?.data?.type ?? ''} ${(e.args?.data?.url ?? '').split('/').slice(-2).join('/')}`.trim(), ms: Math.round(e.dur! / 1000) });
      }
    })
  );
  const done = new Promise<void>((resolve) => cdp.once('Tracing.tracingComplete', () => resolve()));
  await cdp.send('Tracing.start', { categories: 'cc,disabled-by-default-devtools.timeline.frame,devtools.timeline', transferMode: 'ReportEvents' });
  await work();
  await cdp.send('Tracing.end');
  await done;
  const stamps = events.map((e) => e.ts).sort((a, b) => a - b);
  const gaps = stamps.slice(1).map((t, i) => (t - stamps[i]) / 1000).sort((a, b) => a - b);
  const q = (p: number) => gaps[Math.floor(gaps.length * p)] ?? 0;

  return { drawFrames: stamps.length, gapMsP50: +q(0.5).toFixed(1), gapMsP95: +q(0.95).toFixed(1), gapMsMax: +(gaps[gaps.length - 1] ?? 0).toFixed(1), fpsP50: +(1000 / (q(0.5) || 1)).toFixed(1), fpsP95: +(1000 / (q(0.95) || 1)).toFixed(1) };
};

const gesture = async () => {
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
};

const run = async (throttle: number) => {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  await page.evaluate(() => {
    const w = window as any;
    w.__long = [];
    w.__shift = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__long.push({ ms: e.duration, at: Math.round(e.startTime), attr: (e as any).attribution?.[0]?.containerSrc ?? '' }))).observe({ entryTypes: ['longtask'] });
    new PerformanceObserver((l) => l.getEntries().forEach((e: any) => (w.__shift += e.hadRecentInput ? 0 : e.value))).observe({ entryTypes: ['layout-shift'] });
  });
  const traced = await trace(gesture);
  const out = await page.evaluate(() => {
    const w = window as any;
    return {
      longTasks: w.__long.length,
      longMs: Math.round(w.__long.reduce((a: number, b: { ms: number }) => a + b.ms, 0)),
      longest: Math.round(Math.max(0, ...w.__long.map((l: { ms: number }) => l.ms))),
      layoutShift: +w.__shift.toFixed(4),
      iframes: document.querySelectorAll('[data-testid=canvas-frame] iframe').length,
      ready: document.querySelectorAll('[data-testid=canvas-frame] iframe[data-ready=true]').length,
      cards: document.querySelectorAll('[data-testid=canvas-frame]').length
    };
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  return { ...traced, ...out, heavy: heavySummary() };
};

const decode = async (shots: string[]) => {
  const out = await page.evaluate(async (list) => {
    const bitmaps = await Promise.all(list.map(async (b64) => createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob())));
    return bitmaps.map((b) => [b.width, b.height]);
  }, shots);

  return out;
};

const cardPixels = async (shots: string[], rect: { x: number; y: number; width: number; height: number }, scale: number) => {
  const stats = await page.evaluate(
    async ({ list, rect, scale }) => {
      const draw = async (b64: string) => {
        const bmp = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${b64}`)).blob());
        const c = new OffscreenCanvas(Math.round(rect.width * scale), Math.round(rect.height * scale));
        const ctx = c.getContext('2d')!;
        ctx.drawImage(bmp, Math.round(rect.x * scale), Math.round(rect.y * scale), c.width, c.height, 0, 0, c.width, c.height);

        return ctx.getImageData(0, 0, c.width, c.height).data;
      };
      const frames = await Promise.all(list.map(draw));
      const mean = (d: Uint8ClampedArray) => {
        let s = 0;
        for (let i = 0; i < d.length; i += 4) {
          s += (d[i] + d[i + 1] + d[i + 2]) / 3;
        }

        return s / (d.length / 4);
      };
      const diff = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
        let max = 0;
        let over = 0;
        for (let i = 0; i < a.length; i += 4) {
          const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
          max = Math.max(max, d);
          over += d > 8 ? 1 : 0;
        }

        return { max, overPct: +((over / (a.length / 4)) * 100).toFixed(3) };
      };

      return { means: frames.map(mean), steps: frames.slice(1).map((f, i) => diff(frames[i], f)) };
    },
    { list: shots, rect, scale }
  );

  return stats;
};

await page.locator('[data-testid="pages-tab"]').click();
await page.locator('[data-testid="page-row"]').first().waitFor();
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 });
const opened = Date.now();
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid="pages-canvas"]').waitFor();
await page.waitForFunction((n) => document.querySelectorAll('[data-testid="canvas-frame"]').length >= n, MIN_CARDS, { timeout: 120_000 });
const firstCardsMs = Date.now() - opened;
await page.locator('[data-testid="canvas-fit"]').click();
await page.waitForFunction(() => document.querySelector('[data-testid="canvas-frame"] iframe[data-ready=true]'), undefined, { timeout: 120_000 });
const firstLiveMs = Date.now() - opened;
await page.waitForTimeout(4000);
const settled = await page.evaluate(() => ({ ready: document.querySelectorAll('iframe[data-ready=true]').length, iframes: document.querySelectorAll('[data-testid=canvas-frame] iframe').length, snaps: document.querySelectorAll('[data-snap=true]').length, cards: document.querySelectorAll('[data-testid=canvas-frame]').length }));
await page.screenshot({ path: join(SHOTS, `perf-${TAG}-overview.png`) });

const desktop = await run(1);
const throttled = await run(4);

await page.evaluate(() => {
  const w = window as any;
  w.__reveals = [];
  new MutationObserver((ms) =>
    ms.forEach((m) => {
      const el = m.target as HTMLElement;
      if (el.tagName === 'IFRAME' && el.classList.contains('shown') && !(m.oldValue ?? '').includes('shown')) {
        const r = el.getBoundingClientRect();
        w.__reveals.push({ at: performance.timeOrigin + performance.now(), rect: { x: r.x, y: r.y, width: r.width, height: r.height } });
      }
    })
  ).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
});
const box = (await page.locator('[data-testid=pages-canvas]').boundingBox())!;
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.keyboard.down('Control');
for (let i = 0; i < 25; i++) {
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(20);
}
await page.keyboard.up('Control');
await page.waitForTimeout(2500);
await page.locator('[data-testid="canvas-fit"]').click();
await page.waitForTimeout(5000);
const reveals: { at: number; rect: { x: number; y: number; width: number; height: number } }[] = await page.evaluate(() => (window as any).__reveals);
await cdp.send('Page.stopScreencast');

const swaps: { card: number; maxDiff: number; overPct: number; minMean: number; maxMean: number; framesAround: number }[] = [];
const viewport = page.viewportSize()!;
const sizes = frames.length ? (await decode([frames[0].data]))[0] : [viewport.width, viewport.height];
const scale = sizes[0] / viewport.width;
const sampled = reveals.filter((r) => r.rect.width > 80).slice(0, 6);
for (const [index, reveal] of sampled.entries()) {
  const around = frames.filter((f) => Math.abs(f.ts * 1000 - reveal.at) < SWAP_WINDOW_MS);
  if (around.length < 2) {
    continue;
  }
  const inset = { x: reveal.rect.x + 4, y: reveal.rect.y + 4, width: Math.max(8, reveal.rect.width - 8), height: Math.max(8, reveal.rect.height - 8) };
  const stats = await cardPixels(around.map((f) => f.data), inset, scale);
  swaps.push({ card: index, maxDiff: Math.max(...stats.steps.map((s) => s.max)), overPct: Math.max(...stats.steps.map((s) => s.overPct)), minMean: Math.round(Math.min(...stats.means)), maxMean: Math.round(Math.max(...stats.means)), framesAround: around.length });
}

const videoDir = join(SHOTS, `frames-${TAG}`);
rmSync(videoDir, { recursive: true, force: true });
mkdirSync(videoDir, { recursive: true });
const list: string[] = [];
frames.forEach((f, i) => {
  const name = `f${String(i).padStart(5, '0')}.jpg`;
  writeFileSync(join(videoDir, name), Buffer.from(f.data, 'base64'));
  const next = frames[i + 1];
  list.push(`file '${name}'`, `duration ${next ? Math.max(0.001, next.ts - f.ts).toFixed(4) : '0.05'}`);
});
writeFileSync(join(videoDir, 'list.txt'), list.join('\n'));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(videoDir, 'list.txt'), '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p', join(SHOTS, `flows-${TAG}.mp4`)]);

const result = { firstCardsMs, firstLiveMs, settled, desktop, throttled, swapsObserved: reveals.length, swaps, screencastFrames: frames.length };
writeFileSync(join(SHOTS, `perf-${TAG}.json`), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
process.exit(0);
