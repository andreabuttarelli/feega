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
const MIN_EVENT_US = Number(process.env.MIN_EVENT_US ?? 20000);
const STILL_BEFORE_MS = 150;

type Frame = { data: string; ts: number };

const panel = await openPanel(APP, undefined, undefined, undefined, { opensOnFlows: true });
const { page } = panel;
const cdp = await page.context().newCDPSession(page);

const frames: Frame[] = [];
cdp.on('Page.screencastFrame', (event) => {
  frames.push({ data: event.data, ts: event.metadata.timestamp! });
  void cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }).catch(() => undefined);
});

const heavy: { name: string; ms: number; pid: number }[] = [];
const heavySummary = () => {
  const hostPid = heavy.find((h) => h.name.includes('panel.js'))?.pid;
  const by = new Map<string, { n: number; ms: number }>();
  heavy.forEach((h) => {
    const name = `${h.name} ${h.pid === hostPid ? '[host]' : '[other]'}`;
    by.set(name, { n: (by.get(name)?.n ?? 0) + 1, ms: (by.get(name)?.ms ?? 0) + h.ms });
  });

  return [...by.entries()].sort((a, b) => b[1].ms - a[1].ms).slice(0, Number(process.env.TOP ?? 12)).map(([name, v]) => ({ name, ...v }));
};

const trace = async (work: () => Promise<void>) => {
  const events: { name: string; ts: number }[] = [];
  heavy.length = 0;
  cdp.on('Tracing.dataCollected', (chunk) =>
    chunk.value.forEach((e: { name: string; ts: number; ph: string; pid: number; dur?: number; args?: { data?: { url?: string; functionName?: string; type?: string } } }) => {
      if (e.name === 'DrawFrame') {
        events.push({ name: e.name, ts: e.ts });
      }
      if (e.ph === 'X' && (e.dur ?? 0) >= MIN_EVENT_US && e.name !== 'RunTask' && e.name !== 'ThreadControllerImpl::RunTask') {
        heavy.push({ name: `${e.name} ${e.args?.data?.functionName ?? e.args?.data?.type ?? ''} ${(e.args?.data?.url ?? '').split('/').slice(-2).join('/')}`.trim(), ms: Math.round(e.dur! / 1000), pid: e.pid });
      }
    })
  );
  const done = new Promise<void>((resolve) => cdp.once('Tracing.tracingComplete', () => resolve()));
  await cdp.send('Tracing.start', { categories: process.env.TRACE_CATS ?? 'cc,disabled-by-default-devtools.timeline.frame,devtools.timeline', transferMode: 'ReportEvents' });
  await work();
  await cdp.send('Tracing.end');
  await done;
  const stamps = events.map((e) => e.ts).sort((a, b) => a - b);
  const gaps = stamps.slice(1).map((t, i) => (t - stamps[i]) / 1000).sort((a, b) => a - b);
  const q = (p: number) => gaps[Math.floor(gaps.length * p)] ?? 0;

  return { drawFrames: stamps.length, gapMsP50: +q(0.5).toFixed(1), gapMsP95: +q(0.95).toFixed(1), gapMsMax: +(gaps[gaps.length - 1] ?? 0).toFixed(1), fpsP50: +(1000 / (q(0.5) || 1)).toFixed(1), fpsP95: +(1000 / (q(0.95) || 1)).toFixed(1) };
};

let mid: { parked: number; shown: number; iframes: number } | null = null;

const gesture = async () => {
  const box = (await page.locator('[data-testid=pages-canvas]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.evaluate(() => {
    const w = window as any;
    w.__raf = [];
    w.__rafOn = true;
    const tick = (t: number) => {
      w.__raf.push(t);
      w.__rafOn && requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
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
    if (!mid && Date.now() - t0 > GESTURE_MS / 2) {
      mid = await page.evaluate(() => ({ parked: document.querySelectorAll('iframe.parked').length, shown: document.querySelectorAll('iframe.shown').length, iframes: document.querySelectorAll('[data-testid=canvas-frame] iframe').length }));
    }
  }
  await page.evaluate(() => ((window as any).__rafOn = false));
  await page.waitForTimeout(1500);
};

const QUIET_MS = 1500;
const QUIET_LIMIT_MS = 40000;

const quiet = async () => {
  const idle = () => page.evaluate(() => document.querySelectorAll('[data-testid=canvas-frame][data-live=true] iframe:not([data-ready=true])').length === 0 && document.querySelectorAll('body > iframe[aria-hidden]').length === 0);
  const t0 = Date.now();
  let since = Date.now();
  while (Date.now() - since < QUIET_MS && Date.now() - t0 < QUIET_LIMIT_MS) {
    await page.waitForTimeout(100);
    since = (await idle()) ? since : Date.now();
  }
};

const run = async (throttle: number) => {
  await quiet();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  await page.evaluate(() => {
    const w = window as any;
    w.__long = [];
    w.__shift = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__long.push({ ms: e.duration, at: Math.round(e.startTime), attr: (e as any).attribution?.[0]?.containerSrc ?? '' }))).observe({ entryTypes: ['longtask'] });
    new PerformanceObserver((l) => l.getEntries().forEach((e: any) => (w.__shift += e.hadRecentInput ? 0 : e.value))).observe({ entryTypes: ['layout-shift'] });
  });
  const profiling = Boolean(process.env.PROFILE) && throttle > 1;
  if (profiling) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
    await cdp.send('Profiler.start');
  }
  const traced = await trace(gesture);
  if (profiling) {
    const { profile } = await cdp.send('Profiler.stop');
    const self = new Map<number, number>();
    profile.samples!.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas![i] ?? 0)));
    const byName = new Map<string, number>();
    profile.nodes.forEach((n) => {
      const name = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-1)[0]}:${n.callFrame.lineNumber}:${n.callFrame.columnNumber}`;
      byName.set(name, (byName.get(name) ?? 0) + (self.get(n.id) ?? 0));
    });
    const top = [...byName.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([name, us]) => `${Math.round(us / 1000)}ms ${name}`);
    writeFileSync(join(SHOTS, `profile-${TAG}.txt`), top.join('\n'));
  }
  const heap = await cdp.send('Runtime.getHeapUsage');
  const out = await page.evaluate(() => {
    const w = window as any;
    return {
      longTasks: w.__long.length,
      longMs: Math.round(w.__long.reduce((a: number, b: { ms: number }) => a + b.ms, 0)),
      longest: Math.round(Math.max(0, ...w.__long.map((l: { ms: number }) => l.ms))),
      layoutShift: +w.__shift.toFixed(4),
      raf: (() => {
        const gaps = (w.__raf as number[]).slice(1).map((t, i) => t - w.__raf[i]).sort((a, b) => a - b);
        const q = (p: number) => gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * p))] ?? 0;

        return { frames: gaps.length + 1, fpsP50: +(1000 / (q(0.5) || 1)).toFixed(1), fpsP95: +(1000 / (q(0.95) || 1)).toFixed(1), worstMs: Math.round(gaps[gaps.length - 1] ?? 0) };
      })(),
      iframes: document.querySelectorAll('[data-testid=canvas-frame] iframe').length,
      ready: document.querySelectorAll('[data-testid=canvas-frame] iframe[data-ready=true]').length,
      cards: document.querySelectorAll('[data-testid=canvas-frame]').length
    };
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  const midNow = mid;
  mid = null;

  return { ...traced, ...out, heapMb: Math.round(heap.usedSize / 1048576), mid: midNow, heavy: heavySummary() };
};

const decode = async (shots: string[]) => {
  const out = await page.evaluate(async (list) => {
    const bitmaps = await Promise.all(list.map(async (b64) => createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob())));
    return bitmaps.map((b) => [b.width, b.height]);
  }, shots);

  return out;
};

const cardPixels = async (shots: string[], rect: { x: number; y: number; width: number; height: number }, scale: number, mime: string) => {
  const stats = await page.evaluate(
    async ({ list, rect, scale, mime }) => {
      const draw = async (b64: string) => {
        const bmp = await createImageBitmap(await (await fetch(`data:${mime};base64,${b64}`)).blob());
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

      return { means: frames.map(mean), steps: frames.slice(1).map((f, i) => diff(frames[i], f)), raw: diff(frames[0], frames[frames.length - 1]) };
    },
    { list: shots, rect, scale, mime }
  );

  return stats;
};

await page.locator('[data-testid="layers-tab"]').click();
await page.locator('[data-testid="page-row"]').first().waitFor();
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 });
const opened = Date.now();
await page.locator('[data-testid="pages-canvas"]').waitFor();
await page.waitForFunction((n) => document.querySelectorAll('[data-testid="canvas-frame"]').length >= n, MIN_CARDS, { timeout: 120_000 });
const firstCardsMs = Date.now() - opened;
await page.keyboard.press('0');
await page.waitForFunction(() => document.querySelector('[data-testid="canvas-frame"] iframe[data-ready=true]'), undefined, { timeout: 120_000 });
const firstLiveMs = Date.now() - opened;
await page.waitForTimeout(4000);
const settled = await page.evaluate(() => ({ ready: document.querySelectorAll('iframe[data-ready=true]').length, iframes: document.querySelectorAll('[data-testid=canvas-frame] iframe').length, snaps: document.querySelectorAll('[data-snap=true]').length, cards: document.querySelectorAll('[data-testid=canvas-frame]').length }));
await page.screenshot({ path: join(SHOTS, `perf-${TAG}-overview.png`) });

await page.evaluate(() => {
  const w = window as any;
  w.__session = { moving: 0, still: 0, off: 0, skeleton_moving: 0, skeleton_still: 0, skeleton_off: 0 };
  const world = document.querySelector('[data-testid=pages-canvas] .world') as HTMLElement;
  let last = world.style.transform;
  let movedAt = 0;
  const watch = () => {
    if (world.style.transform !== last) {
      last = world.style.transform;
      movedAt = performance.now();
    }
    requestAnimationFrame(watch);
  };
  watch();
  new MutationObserver((ms) =>
    ms.forEach((m) => {
      const el = m.target as HTMLElement;
      if (el.tagName !== 'IFRAME' || !el.classList.contains('shown') || (m.oldValue ?? '').includes('shown')) {
        return;
      }
      const hasPicture = (el.closest('[data-testid=canvas-frame]') as HTMLElement | null)?.dataset.snap === 'true';
      const r = el.getBoundingClientRect();
      const onScreen = r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
      const kind = !onScreen ? 'off' : performance.now() - movedAt < 300 ? 'moving' : 'still';
      const key = hasPicture ? kind : `skeleton_${kind}`;
      w.__session[key]++;
    })
  ).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
});

if (process.env.PAN) {
  const box = (await page.locator('[data-testid=pages-canvas]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const extentOf = () =>
    page.evaluate(() => {
      const rects = [...document.querySelectorAll('[data-testid=canvas-frame]')].map((e) => e.getBoundingClientRect());
      return { w: Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left)), h: Math.max(...rects.map((r) => r.bottom)) - Math.min(...rects.map((r) => r.top)) };
    });
  let extent = await extentOf();
  for (let attempt = 0; attempt < 10 && extent.w < 3000; attempt++) {
    await page.keyboard.press('Shift+Digit0');
    await page.waitForTimeout(800);
    extent = await extentOf();
  }
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const w = window as any;
    w.__sk = { frames: 0, withSkeleton: 0, cardFrames: 0, skeletonCards: 0, worst: 0 };
    w.__skOn = true;
    const look = () => {
      let cards = 0;
      let skeletons = 0;
      document.querySelectorAll('[data-testid=canvas-frame]').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 80 || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) {
          return;
        }
        cards++;
        const shown = el.querySelector('iframe.shown') !== null;
        const picture = (el as HTMLElement).dataset.snap === 'true';
        if (!shown && !picture) {
          skeletons++;
        }
      });
      w.__sk.frames++;
      w.__sk.cardFrames += cards;
      w.__sk.skeletonCards += skeletons;
      w.__sk.withSkeleton += skeletons > 0 ? 1 : 0;
      w.__sk.worst = Math.max(w.__sk.worst, skeletons);
      w.__skOn && requestAnimationFrame(look);
    };
    look();
  });
  const STEP = 40;
  const sweep = async (dx: number, dy: number, total: number, pause: number) => {
    for (let moved = 0; moved < total; moved += STEP) {
      await page.mouse.wheel(dx * STEP, dy * STEP);
      await page.waitForTimeout(pause);
    }
  };
  const rows = Math.ceil(extent.h / box.height);
  for (let row = 0; row < rows; row++) {
    await sweep(row % 2 ? -1 : 1, 0, extent.w, 16);
    await sweep(0, 1, box.height * 0.8, 16);
  }
  await sweep(-1, 0, extent.w, 4);
  await sweep(0, -1, extent.h, 4);
  await page.waitForTimeout(3000);
  const session = await page.evaluate(() => ({ ...(window as any).__session, ...(window as any).__sk }));
  const settled2 = await page.evaluate(() => ({ ready: document.querySelectorAll('iframe[data-ready=true]').length, snaps: document.querySelectorAll('[data-snap=true]').length }));
  writeFileSync(join(SHOTS, `perf-${TAG}.json`), JSON.stringify({ pan: { extent, rows, session, settled2 } }, null, 2));
  console.log(TAG, 'PAN', JSON.stringify({ extent, rows, session, settled2 }));
  process.exit(0);
}

const desktop = await run(1);
const throttled = await run(4);
const session = await page.evaluate(() => (window as any).__session);
if (process.env.FPS_ONLY) {
  writeFileSync(join(SHOTS, `perf-${TAG}.json`), JSON.stringify({ firstCardsMs, firstLiveMs, settled, desktop, throttled, session, swaps: [], swapsObserved: 0 }, null, 2));
  process.exit(0);
}

const gestureFrames = frames.splice(0, frames.length);
await cdp.send('Page.stopScreencast');
await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });

await page.evaluate(() => {
  const w = window as any;
  w.__reveals = [];
  w.__moves = [];
  const world = document.querySelector('[data-testid=pages-canvas] .world') as HTMLElement;
  const sample = () => {
    w.__moves.push({ at: performance.timeOrigin + performance.now(), t: world.style.transform });
    requestAnimationFrame(sample);
  };
  sample();
  new MutationObserver((ms) =>
    ms.forEach((m) => {
      const el = m.target as HTMLElement;
      if (el.tagName === 'IFRAME' && el.classList.contains('shown') && !(m.oldValue ?? '').includes('shown')) {
        const r = el.getBoundingClientRect();
        w.__reveals.push({ at: performance.timeOrigin + performance.now(), picture: (el.closest('[data-testid=canvas-frame]') as HTMLElement | null)?.dataset.snap === 'true', rect: { x: r.x, y: r.y, width: r.width, height: r.height }, onScreen: r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight });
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
await page.keyboard.press('0');
await page.waitForTimeout(5000);
const reveals: { at: number; picture: boolean; onScreen: boolean; rect: { x: number; y: number; width: number; height: number } }[] = await page.evaluate(() => (window as any).__reveals);
const moves: { at: number; t: string }[] = await page.evaluate(() => (window as any).__moves);
await cdp.send('Page.stopScreencast');

const stationary = (at: number) => {
  const near = moves.filter((m) => m.at > at - STILL_BEFORE_MS && m.at < at + SWAP_WINDOW_MS);

  return near.length > 0 && near.every((m) => m.t === near[0].t);
};

const f_after = (f: Frame, at: number) => f.ts * 1000 > at;
const swaps: { card: number; stepMax: number; stepOverPct: number; picture: boolean; steps: string; trace: string; maxDiff: number; overPct: number; minMean: number; maxMean: number; dark: number; framesAround: number }[] = [];
const viewport = page.viewportSize()!;
const sizes = frames.length ? (await decode([frames[0].data]))[0] : [viewport.width, viewport.height];
const scale = sizes[0] / viewport.width;
const still = reveals.filter((r) => r.rect.width > 80 && stationary(r.at));
const sampled = still.slice(0, 8);
let worst: { diff: number; before: string; after: string } | null = null;
for (const [index, reveal] of sampled.entries()) {
  const earlier = frames.filter((f) => f.ts * 1000 <= reveal.at);
  const around = [...earlier.slice(-1), ...frames.filter((f) => f.ts * 1000 > reveal.at && f.ts * 1000 < reveal.at + SWAP_WINDOW_MS)];
  if (around.length < 2) {
    continue;
  }
  const hadPicture = reveal.picture;
  const inset = { x: reveal.rect.x + 4, y: reveal.rect.y + 4, width: Math.max(8, reveal.rect.width - 8), height: Math.max(8, reveal.rect.height - 8) };
  const stats = await cardPixels(around.map((f) => f.data), inset, scale, 'image/png');
  const lastIndex = stats.means.length - 1;
  const settledMean = stats.means[lastIndex];
  const maxDiff = stats.raw.max;
  const after = stats.steps.slice(1);
  swaps.push({ card: index, steps: stats.steps.map((st) => `${st.max}/${st.overPct}`).join(' '), trace: around.map((f, n) => `${Math.round(f.ts * 1000 - reveal.at)}ms:${Math.round(stats.means[n])}`).join(' '), maxDiff, overPct: stats.raw.overPct, stepMax: Math.max(0, ...after.map((st) => st.max)), stepOverPct: Math.max(0, ...after.map((st) => st.overPct)), minMean: Math.round(Math.min(...stats.means)), maxMean: Math.round(Math.max(...stats.means)), dark: stats.means.filter((m, n) => (hadPicture || f_after(around[n], reveal.at)) && m < settledMean * 0.5).length, picture: hadPicture, framesAround: around.length });
  if (!worst || maxDiff > worst.diff) {
    worst = { diff: maxDiff, before: around[0].data, after: around[around.length - 1].data };
  }
}
if (worst) {
  writeFileSync(join(SHOTS, `swap-${TAG}-before.png`), Buffer.from(worst.before, 'base64'));
  writeFileSync(join(SHOTS, `swap-${TAG}-after.png`), Buffer.from(worst.after, 'base64'));
}

const videoDir = join(SHOTS, `frames-${TAG}`);
rmSync(videoDir, { recursive: true, force: true });
mkdirSync(videoDir, { recursive: true });
const list: string[] = [];
gestureFrames.forEach((f, i) => {
  const name = `f${String(i).padStart(5, '0')}.jpg`;
  writeFileSync(join(videoDir, name), Buffer.from(f.data, 'base64'));
  const next = gestureFrames[i + 1];
  list.push(`file '${name}'`, `duration ${next ? Math.max(0.001, next.ts - f.ts).toFixed(4) : '0.05'}`);
});
writeFileSync(join(videoDir, 'list.txt'), list.join('\n'));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(videoDir, 'list.txt'), '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p', join(SHOTS, `flows-${TAG}.mp4`)]);

const result = { firstCardsMs, firstLiveMs, settled, desktop, throttled, session, swapsObserved: reveals.length, onScreenSwapsMoving: reveals.filter((r) => r.picture && r.onScreen && !stationary(r.at)).length, onScreenSwapsStill: reveals.filter((r) => r.picture && r.onScreen && stationary(r.at)).length, offScreenSwaps: reveals.filter((r) => r.picture && !r.onScreen).length, swapsStationary: still.length, swaps, screencastFrames: gestureFrames.length };
writeFileSync(join(SHOTS, `perf-${TAG}.json`), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
process.exit(0);
