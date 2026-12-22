import { execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type CDPSession, type Frame, type Page } from 'playwright';
import { DARK, openPanel } from './harness.mts';

const SITE = fileURLToPath(new URL('../../landing', import.meta.url));
const OUT = process.env.SHOTS_DIR!;
const TAG = process.env.PERF_TAG ?? 'before';
const THROTTLES = (process.env.THROTTLES ?? '1,4').split(',').map(Number);
const ONLY = process.env.ONLY?.split(',');
const RAW_PORT = 5190;
const SCROLL_MS = 4000;
const WHEEL_STEP = 90;
const WHEEL_EVERY_MS = 16;
const SETTLE_MS = 3000;
const DROPPED_GAP_MS = 25;
const READY_WAIT_MS = 180_000;
const VIEW = { width: Number(process.env.VIEW_W ?? 1800), height: Number(process.env.VIEW_H ?? 1100) };
const loadNow = () => execSync('uptime').toString().replace(/^.*load averages?: /, '').trim();

mkdirSync(OUT, { recursive: true });

const PROBES = `(() => {
  if (window.__probes) return;
  const p = (window.__probes = { mo: [], ro: [], canvases: 0, contexts: 0, posts: 0, messages: 0, raf: 0 });
  const where = () => ((new Error().stack || '').split('\\n').slice(3).find((l) => !/__probes|<anonymous>:/.test(l)) || '').replace(/^\\s*at\\s+/, '').replace(/https?:\\/\\/[^/]+/, '').slice(0, 90);
  const wrap = (Native, bucket) => class extends Native {
    constructor(cb) {
      const site = where();
      const entry = { site, calls: 0, ms: 0 };
      bucket.push(entry);
      super((...args) => { const t = performance.now(); try { return cb(...args); } finally { entry.calls++; entry.ms += performance.now() - t; } });
    }
  };
  window.MutationObserver = wrap(window.MutationObserver, p.mo);
  window.ResizeObserver = wrap(window.ResizeObserver, p.ro);
  const create = document.createElement.bind(document);
  document.createElement = (name, ...rest) => { String(name).toLowerCase() === 'canvas' && p.canvases++; return create(name, ...rest); };
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (...args) { p.contexts++; return get.apply(this, args); };
  const post = Window.prototype.postMessage;
  Window.prototype.postMessage = function (...args) { p.posts++; return post.apply(this, args); };
  window.addEventListener('message', () => p.messages++, true);
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => { p.raf++; cb(t); });
})();`;

const RECORDER = `(() => {
  const w = window;
  w.__rec = { raf: [], long: [], on: true };
  const tick = (t) => { w.__rec.raf.push(t); w.__rec.on && requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__rec.long.push(e.duration))).observe({ entryTypes: ['longtask'] });
})()`;

type Where = { page: Page; target: Frame | Page; scrollAt: { x: number; y: number }; top?: Frame | Page };

const quantile = (xs: number[], q: number) => xs[Math.min(xs.length - 1, Math.floor(xs.length * q))] ?? 0;

async function readRecorder(target: Frame | Page) {
  return target.evaluate(() => {
    const w = window as unknown as { __rec: { raf: number[]; long: number[]; on: boolean }; __probes?: Record<string, unknown> };
    w.__rec.on = false;
    const gaps = w.__rec.raf.slice(1).map((t, i) => t - w.__rec.raf[i]);
    return { gaps, long: w.__rec.long, probes: JSON.parse(JSON.stringify(w.__probes ?? {})) };
  });
}

const summarize = (gaps: number[], long: number[]) => {
  const sorted = [...gaps].sort((a, b) => a - b);

  return {
    frames: gaps.length + 1,
    fpsP50: +(1000 / (quantile(sorted, 0.5) || 1)).toFixed(1),
    fpsP95: +(1000 / (quantile(sorted, 0.95) || 1)).toFixed(1),
    gapP95Ms: +quantile(sorted, 0.95).toFixed(1),
    worstMs: Math.round(sorted[sorted.length - 1] ?? 0),
    dropped: gaps.filter((g) => g > DROPPED_GAP_MS).length,
    longTasks: long.length,
    longMs: Math.round(long.reduce((a, b) => a + b, 0))
  };
};

const metricsOf = async (cdp: CDPSession) => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));

const DELTAS = ['LayoutCount', 'RecalcStyleCount', 'LayoutDuration', 'RecalcStyleDuration', 'ScriptDuration', 'TaskDuration', 'Nodes', 'JSHeapUsedSize'];

async function scroll(where: Where) {
  await where.page.mouse.move(where.scrollAt.x, where.scrollAt.y);
  const t0 = Date.now();
  let direction = 1;
  let travelled = 0;
  while (Date.now() - t0 < SCROLL_MS) {
    await where.page.mouse.wheel(0, WHEEL_STEP * direction);
    travelled += WHEEL_STEP;
    if (travelled > 6000) {
      direction = -direction;
      travelled = 0;
    }
    await where.page.waitForTimeout(WHEEL_EVERY_MS);
  }
}

async function measure(where: Where, cdp: CDPSession, throttle: number) {
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  await where.page.waitForTimeout(SETTLE_MS);
  await where.target.evaluate(RECORDER);
  where.top && (await where.top.evaluate(RECORDER));
  const before = await metricsOf(cdp);
  await scroll(where);
  await where.page.waitForTimeout(300);
  const after = await metricsOf(cdp);
  const rec = await readRecorder(where.target);
  const topRec = where.top ? await readTop(where.top) : null;
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const delta = Object.fromEntries(DELTAS.map((k) => [k, +((after[k] ?? 0) - (before[k] ?? 0)).toFixed(k.includes('Duration') ? 3 : 0)]));
  const inFrame = summarize(rec.gaps, rec.long);

  return { frame: inFrame, top: topRec, metrics: { ...delta, heapMb: Math.round((after.JSHeapUsedSize ?? 0) / 1048576), nodes: after.Nodes }, probes: rec.probes };
}

async function readTop(top: Frame | Page) {
  const rec = await readRecorder(top);

  return summarize(rec.gaps, rec.long);
}

async function profiled(run: () => Promise<void>, cdp: CDPSession, label: string, throttle: number) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  const counts = new Map<string, number>();
  const heavy: { name: string; ms: number }[] = [];
  const share = { messageMs: 0, taskMs: 0, rasterMs: 0, messages: 0 };
  cdp.on('Tracing.dataCollected', (chunk) =>
    chunk.value.forEach((e: { name: string; ph: string; dur?: number; args?: { data?: { url?: string; functionName?: string; type?: string } } }) => {
      counts.set(e.name, (counts.get(e.name) ?? 0) + 1);
      if (e.ph === 'X' && e.name === 'EventDispatch' && e.args?.data?.type === 'message') {
        share.messageMs += (e.dur ?? 0) / 1000;
        share.messages++;
      }
      e.ph === 'X' && e.name === 'RunTask' && (share.taskMs += (e.dur ?? 0) / 1000);
      e.ph === 'X' && e.name === 'RasterTask' && (share.rasterMs += (e.dur ?? 0) / 1000);
      if (e.ph === 'X' && (e.dur ?? 0) > 16000 && e.name !== 'RunTask' && e.name !== 'ThreadControllerImpl::RunTask') {
        heavy.push({ name: `${e.name} ${e.args?.data?.functionName ?? ''} ${(e.args?.data?.url ?? '').split('/').slice(-1)[0]}`.trim(), ms: Math.round(e.dur! / 1000) });
      }
    })
  );
  const done = new Promise<void>((resolve) => cdp.once('Tracing.tracingComplete', () => resolve()));
  await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline.frame,cc', transferMode: 'ReportEvents' });
  await cdp.send('Profiler.start');
  const t0 = performance.now();
  await run();
  const { profile } = await cdp.send('Profiler.stop');
  await cdp.send('Tracing.end');
  await done;
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const self = new Map<number, number>();
  profile.samples!.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas![i] ?? 0)));
  const byName = new Map<string, number>();
  profile.nodes.forEach((n) => {
    const name = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.replace(/https?:\/\/[^/]+/, '').slice(0, 70)}:${n.callFrame.lineNumber}`;
    byName.set(name, (byName.get(name) ?? 0) + (self.get(n.id) ?? 0));
  });
  const total = [...byName.values()].reduce((a, b) => a + b, 0);
  const top = [...byName.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([name, us]) => `${Math.round(us / 1000)}ms ${((us / total) * 100).toFixed(1)}% ${name}`);
  writeFileSync(join(OUT, `profile-${label}-x${throttle}.txt`), top.join('\n'));
  writeFileSync(join(OUT, `profile-${label}-x${throttle}.cpuprofile`), JSON.stringify(profile));
  const keep = ['Layout', 'UpdateLayoutTree', 'Paint', 'PrePaint', 'Layerize', 'DrawFrame', 'FunctionCall', 'TimerFire', 'FireAnimationFrame', 'EventDispatch', 'ResizeObserver', 'MutationObserver', 'HitTest', 'ScheduleStyleRecalculation', 'RasterTask', 'ImageDecodeTask'];
  const events = Object.fromEntries(keep.map((k) => [k, counts.get(k) ?? 0]));

  return { share: { ...share, messageMs: Math.round(share.messageMs), taskMs: Math.round(share.taskMs), rasterMs: Math.round(share.rasterMs), traceMs: Math.round(performance.now() - t0) }, events, heavy: heavy.sort((a, b) => b.ms - a.ms).slice(0, 12), top: top.slice(0, 12) };
}

function startRaw() {
  const child = spawn('npx', ['vite', 'dev', '--port', String(RAW_PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: SITE, stdio: 'ignore', env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });

  return child;
}

async function waitUp(url: string) {
  const t0 = Date.now();
  while (Date.now() - t0 < READY_WAIT_MS) {
    const ok = await fetch(url).then((r) => r.ok).catch(() => false);
    if (ok) {
      return;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`down ${url}`);
}

type ProcRow = { type: string; id: number; cpuTime: number };
const procsOf = async (cdp: CDPSession): Promise<ProcRow[]> => (await (cdp as unknown as { send: (m: string) => Promise<{ processInfo: ProcRow[] }> }).send('SystemInfo.getProcessInfo')).processInfo;
const rssMb = (pid: number) => { try { return Math.round(Number(execSync(`ps -o rss= -p ${pid}`).toString().trim()) / 1024); } catch { return 0; } };

const results: Record<string, unknown> = {};
const save = () => writeFileSync(join(OUT, `results-${TAG}.json`), JSON.stringify(results, null, 2));

async function standalone(label: string, url: string, browser: Awaited<ReturnType<typeof chromium.launch>>) {
  for (const throttle of THROTTLES) {
    const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: 2 });
    await page.addInitScript(PROBES);
    await page.goto(url, { waitUntil: 'load' });
    const cdp = await page.context().newCDPSession(page);
    const where: Where = { page, target: page, scrollAt: { x: VIEW.width / 2, y: VIEW.height / 2 } };
    results[`${label}@x${throttle}`] = await measure(where, cdp, throttle);
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(SETTLE_MS);
    results[`${label}@x${throttle}`] = { ...(results[`${label}@x${throttle}`] as object), trace: await profiled(() => scroll(where), cdp, label, throttle) };
    save();
    await page.close();
  }
}

const want = (name: string) => !ONLY || ONLY.includes(name);

const raw = startRaw();
const root = join(SITE, '..', 'landing-run');
rmSync(root, { recursive: true, force: true });
cpSync(SITE, root, { recursive: true, filter: (from) => !/node_modules|\.svelte-kit|\/e2e/.test(from) });
symlinkSync(join(SITE, 'node_modules'), join(root, 'node_modules'));

try {
  await waitUp(`http://127.0.0.1:${RAW_PORT}/`);
  const bare = await chromium.launch({ headless: process.env.HEADED !== '1' });
  want('raw') && (await standalone('raw', `http://127.0.0.1:${RAW_PORT}/`, bare));

  const tOpen = Date.now();
  const panel = await openPanel(root, DARK, undefined, undefined, { opensOnFlows: false });
  const { page } = panel;
  await page.setViewportSize(VIEW);
  await page.addInitScript(PROBES);
  const cards = page.locator('[data-testid=canvas-frame] iframe');
  await cards.first().waitFor({ state: 'attached', timeout: READY_WAIT_MS });
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid=canvas-frame] iframe')].every((f) => f.getAttribute('data-ready') === 'true') && document.querySelectorAll('[data-testid=canvas-frame] iframe').length > 0, undefined, { timeout: READY_WAIT_MS });
  results.canvasInteractiveMs = Date.now() - tOpen;
  await page.evaluate(() => {
    const w = window as unknown as { __msgs: Record<string, { n: number; bytes: number }> };
    w.__msgs = {};
    window.addEventListener('message', (e) => {
      const frames = [...document.querySelectorAll('iframe')];
      const from = frames.find((f) => f.contentWindow === e.source);
      const where = from ? (from.closest('[data-testid=play-view]') ? 'play' : `canvas ${from.closest('[data-key]')?.getAttribute('data-key') ?? '?'}`) : 'other';
      const type = String(e.data?.type ?? e.data?.kind ?? typeof e.data);
      const slot = (w.__msgs[`${where} | ${type}`] ??= { n: 0, bytes: 0 });
      slot.n++;
      slot.bytes += JSON.stringify(e.data ?? '').length;
    }, true);
  });
  await page.screenshot({ path: join(OUT, `${TAG}-canvas.png`) });

  await page.evaluate('window.__name = (f) => f');
  await page.evaluate(() => {
    const w = window as unknown as { __hidden: number };
    w.__hidden = 0;
    new MutationObserver((records) => records.forEach((r) => r.addedNodes.forEach((n) => n.parentElement === document.body && (n as HTMLElement).tagName === 'IFRAME' && w.__hidden++))).observe(document.body, { childList: true });
  });
  const hiddenNow = () => page.evaluate(() => document.querySelectorAll('body > iframe[aria-hidden]').length);
  const canvasBox = (await page.locator('[data-testid=pages-canvas]').boundingBox())!;
  const busy = await page.context().newCDPSession(page);
  await busy.send('Performance.enable');
  for (const throttle of want('busy') ? THROTTLES : []) {
    await busy.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    await page.evaluate(RECORDER);
    const hiddenAtStart = await hiddenNow();
    await page.mouse.move(canvasBox.x + canvasBox.width / 2, canvasBox.y + canvasBox.height / 2);
    const t0 = Date.now();
    for (let i = 0; Date.now() - t0 < SCROLL_MS; i++) {
      await page.mouse.wheel(20, 60 * (Math.floor(i / 30) % 2 ? -1 : 1));
      await page.waitForTimeout(WHEEL_EVERY_MS);
    }
    const rec = await readRecorder(page);
    await busy.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    results[`canvas-pan-while-snapshots@x${throttle}`] = { hiddenAtStart, frame: summarize(rec.gaps, rec.long) };
    save();
  }
  const settleStart = Date.now();
  let quietSince = Date.now();
  while (Date.now() - quietSince < 3000 && Date.now() - settleStart < Number(process.env.SETTLE_CAP_MS ?? 240_000)) {
    (await hiddenNow()) > 0 && (quietSince = Date.now());
    await page.waitForTimeout(250);
  }
  results.snapshotSettleMs = quietSince - settleStart + (Date.now() - quietSince < 3000 ? 0 : 0);
  results.snapshotFramesCreated = await page.evaluate(() => (window as unknown as { __hidden: number }).__hidden);
  save();

  want('proxy') && (await standalone('proxy', panel.url, bare));

  if (want('canvas')) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    await cdp.send('HeapProfiler.collectGarbage').catch(() => undefined);
    const canvas = canvasBox;
    results.canvasMemory = { ...(await metricsOf(cdp)), domCounters: await cdp.send('Memory.getDOMCounters') };
    const browserCdp = await page.context().browser()!.newBrowserCDPSession();
    const gesture = async (kind: 'pan' | 'zoom') => {
      await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
      const t0 = Date.now();
      let i = 0;
      while (Date.now() - t0 < SCROLL_MS) {
        kind === 'zoom' && (await page.keyboard.down('Control'));
        await page.mouse.wheel(kind === 'pan' ? 20 : 0, kind === 'zoom' ? (Math.floor(i / 20) % 2 ? -40 : 40) : 60 * (Math.floor(i / 30) % 2 ? -1 : 1));
        kind === 'zoom' && (await page.keyboard.up('Control'));
        await page.waitForTimeout(WHEEL_EVERY_MS);
        i++;
      }
    };
    for (const throttle of THROTTLES) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
      results[`canvas-idle-trace@x${throttle}`] = await profiled(() => page.waitForTimeout(SCROLL_MS), cdp, 'canvas-idle', throttle);
      for (const kind of ['pan', 'zoom'] as const) {
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
        await page.waitForTimeout(SETTLE_MS);
        await page.evaluate(RECORDER);
        const kids = page.frames().filter((f) => f !== page.mainFrame());
        await Promise.all(kids.map((f) => f.evaluate(RECORDER).catch(() => undefined)));
        const procs0 = await procsOf(browserCdp);
        const before = await metricsOf(cdp);
        await gesture(kind);
        await page.waitForTimeout(300);
        const after = await metricsOf(cdp);
        const procs1 = await procsOf(browserCdp);
        const rec = await readRecorder(page);
        const kidRecs = await Promise.all(kids.map((f) => readRecorder(f).then((r) => summarize(r.gaps, r.long)).catch(() => null)));
        const cpu = procs1.map((p) => ({ type: p.type, id: p.id, cpuS: +(p.cpuTime - (procs0.find((q) => q.id === p.id)?.cpuTime ?? 0)).toFixed(2), rssMb: rssMb(p.id) })).filter((p) => p.cpuS > 0.05 || p.rssMb > 150);
        const cpuTotalS = +cpu.reduce((a, p) => a + p.cpuS, 0).toFixed(2);
        const rssTotalMb = procs1.reduce((a, p) => a + rssMb(p.id), 0);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        results[`canvas-${kind}@x${throttle}`] = { load: loadNow(), cpu, cpuTotalS, rssTotalMb, kids: kidRecs, live: await page.evaluate(() => [...document.querySelectorAll('[data-testid=canvas-frame] iframe')].length), frame: summarize(rec.gaps, rec.long), metrics: Object.fromEntries(DELTAS.map((k) => [k, +((after[k] ?? 0) - (before[k] ?? 0)).toFixed(3)])), heapMb: Math.round((after.JSHeapUsedSize ?? 0) / 1048576) };
        save();
        (results[`canvas-${kind}-trace@x${throttle}`] = await profiled(() => gesture(kind), cdp, `canvas-${kind}`, throttle));
      }
    }
    results.canvasFrames = await page.evaluate(() => ({ cards: document.querySelectorAll('[data-testid=canvas-frame]').length, iframes: document.querySelectorAll('[data-testid=canvas-frame] iframe').length, domNodes: document.getElementsByTagName('*').length }));
    await page.evaluate(() => (document.querySelector('[data-testid=pages-canvas]') as HTMLElement | null)?.focus());
    save();
  }

  if (want('select')) {
    const frame = page.locator('[data-testid=canvas-frame] iframe').first().contentFrame();
    const box = await frame.locator('h1').first().boundingBox();
    if (box) {
      const samples: number[] = [];
      for (let i = 0; i < 5; i++) {
        await page.evaluate(() => {
          const w = window as unknown as { __sel: { t0: number; hit: number | null } };
          w.__sel = { t0: 0, hit: null };
          const read = () => `${document.querySelector('[data-testid=pick-outline]')?.getAttribute('style') ?? ''}|${document.querySelector('[data-testid=selection] .where')?.textContent ?? ''}`;
          const before = read();
          document.addEventListener('pointerdown', () => {
            w.__sel.t0 = performance.now();
            const tick = () => {
              const now = read();
              if (now !== before) {
                w.__sel.hit = Math.round(performance.now() - w.__sel.t0);
              } else if (performance.now() - w.__sel.t0 < 3000) {
                requestAnimationFrame(tick);
              }
            };
            requestAnimationFrame(tick);
          }, { capture: true, once: true });
        });
        await page.mouse.click(box.x + 6, box.y + box.height / 2);
        await page.waitForTimeout(1500);
        i === 0 && (await page.screenshot({ path: join(OUT, `${TAG}-selected.png`) }));
        const hit = await page.evaluate(() => (window as unknown as { __sel: { hit: number | null } }).__sel.hit);
        hit !== null && samples.push(hit);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
      }
      results.selectionMs = samples;
      save();
    }
  }

  results.idleMessages = await page.evaluate(() => {
    const w = window as unknown as { __msgs: Record<string, { n: number; bytes: number }> };
    const out = w.__msgs;
    w.__msgs = {};
    return out;
  });
  if (want('play')) {
    await page.locator('[data-testid=page-play]').click();
    await page.locator('[data-testid=play-frame]').waitFor();
    const handle = await page.locator('[data-testid=play-frame]').elementHandle();
    const frame = (await handle!.contentFrame())!;
    await frame.waitForLoadState('load');
    await page.waitForTimeout(SETTLE_MS);
    const box = (await page.locator('[data-testid=play-frame]').boundingBox())!;
    results.canvasFramesRestingInPlay = await Promise.all(
      page.frames().filter((f) => f !== frame && f !== page.mainFrame()).map((f) =>
        f.evaluate(() => new Promise<boolean>((resolve) => {
          let ran = false;
          requestAnimationFrame(() => (ran = true));
          setTimeout(() => resolve(!ran), 600);
        })).then(async (rested) => `${f.url().slice(0, 60)} ${rested ? 'rests' : 'runs'} in ${await f.frameElement().then((el) => el.evaluate((n) => `${n.closest('[data-testid]')?.getAttribute('data-testid')}/${n.closest('[data-key]')?.getAttribute('data-key')}/${n.getAttribute('class')}/${n.getAttribute('aria-hidden')}`)).catch(() => '?')}`).catch(() => null)
      )
    );
    results.playFrameNodes = await Promise.all(
      page.frames().map(async (f) => ({ url: f.url().replace(/^https?:\/\/[^/]+/, '').slice(0, 50) || '(panel)', nodes: await f.evaluate(() => document.getElementsByTagName('*').length).catch(() => -1), hidden: await f.frameElement().then((el) => el.getAttribute('aria-hidden') === 'true').catch(() => false) }))
    );
    const where: Where = { page, target: frame, top: page, scrollAt: { x: box.x + box.width / 2, y: box.y + box.height / 2 } };
    const cdp = await page.context().newCDPSession(page);
    for (const throttle of THROTTLES) {
      results[`play@x${throttle}`] = await measure(where, cdp, throttle);
      results[`playMessages@x${throttle}`] = await page.evaluate(() => {
        const w = window as unknown as { __msgs: Record<string, { n: number; bytes: number }> };
        const out = w.__msgs;
        w.__msgs = {};
        return out;
      });
      await page.screenshot({ path: join(OUT, `${TAG}-play-x${throttle}.png`) });
      results[`play@x${throttle}`] = { ...(results[`play@x${throttle}`] as object), trace: await profiled(() => scroll(where), cdp, 'play', throttle) };
      save();
    }
  }

  await panel.close();
  await bare.close();
} finally {
  raw.kill();
  save();
}
console.log(JSON.stringify(results, null, 1));
process.exit(0);
