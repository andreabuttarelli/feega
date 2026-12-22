import { execSync } from 'node:child_process';
import { loadavg, tmpdir } from 'node:os';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, chromium, type CDPSession, type Page } from 'playwright';
import { TRACE_CATEGORIES, eventsOf, summarise } from './canvas-fps-trace.mts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const OUT = process.env.OUT!;
const LABEL = process.env.LABEL ?? 'run';
const SCENES = (process.env.SCENES ?? 'board10').split(',');
const GESTURES = (process.env.GESTURES ?? 'pan,flick,zoom,fit').split(',');
const RUNS = Number(process.env.RUNS ?? 1);
const DEBUG_PORT = Number(process.env.CDP_PORT ?? 9731);
const SIZE = process.env.SIZE ?? 'default';
const SETTLE_MS = Number(process.env.SETTLE_MS ?? 25_000);
const EVENT_EVERY_MS = 8;
const STUDIO = { width: 2560, height: 1440, deviceScaleFactor: 2 };

mkdirSync(OUT, { recursive: true });

const view = (route: string, device: string, scroll: number, steps: object[]) => JSON.stringify({ route, device, scroll: { top: scroll, inner: [] }, steps });
const click = (name: string) => ({ kind: 'click', label: `Click '${name}'`, src: null, name });
const KINDS = [
  { w: 1280, h: 800, content: view('/', 'desktop', 0, []) },
  { w: 390, h: 844, content: view('/', 'phone', 7620, []) },
  { w: 390, h: 844, content: view('/', 'phone', 0, [click('Menu')]) }
];

function seed(count: number) {
  const boardDir = join(project, '.feega/boards/states');
  rmSync(join(project, '.feega/boards'), { recursive: true, force: true });
  mkdirSync(boardDir, { recursive: true });
  const columns = Math.ceil(Math.sqrt(count));
  const items = Array.from({ length: count }, (_, i) => {
    const kind = KINDS[i % KINDS.length];
    const id = `v${i}`;
    writeFileSync(join(boardDir, `${id}.json`), kind.content);

    return { id, kind: 'view', x: (i % columns) * 1400, y: Math.floor(i / columns) * 900, w: kind.w, h: kind.h, author: null, source: `${id}.json` };
  });
  writeFileSync(join(boardDir, 'board.json'), JSON.stringify({ title: 'Landing', items }));
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

const RECORDER = `(() => {
  const w = window;
  w.__rec = { raf: [], delays: [], on: true, pending: [], ticks: 0, writes: 0, worldWrites: 0 };
  addEventListener('wheel', (e) => w.__rec.pending.push(e.timeStamp), { capture: true, passive: true });
  const tick = (t) => {
    w.__rec.raf.push(t);
    const p = w.__rec.pending; w.__rec.pending = [];
    for (const s of p) w.__rec.delays.push(t - s);
    w.__rec.on && requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  const world = document.querySelector('[data-testid=board-canvas] .world, [data-testid=pages-canvas] .world, .canvas .world');
  new MutationObserver((records) => { w.__rec.writes += records.length; }).observe(document.body, { attributes: true, childList: true, characterData: true, subtree: true });
  world && new MutationObserver((records) => { w.__rec.worldWrites += records.length; w.__rec.ticks += 1; }).observe(world, { attributes: true, attributeFilter: ['style'] });
})()`;

type Rec = { raf: number[]; delays: number[]; ticks: number; writes: number; worldWrites: number };
const quantile = (xs: number[], q: number) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))] : 0);

async function wheels(cdp: CDPSession, at: { x: number; y: number }, deltas: { dx: number; dy: number; ctrl?: boolean }[]) {
  const t0 = Date.now();
  for (let i = 0; i < deltas.length; i++) {
    const d = deltas[i];
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at.x, y: at.y, deltaX: d.dx, deltaY: d.dy, modifiers: d.ctrl ? 2 : 0 });
    const wait = t0 + (i + 1) * EVENT_EVERY_MS - Date.now();
    wait > 0 && (await sleep(wait));
  }
}

const sine = (n: number, amp: number, periods: number) => Array.from({ length: n }, (_, i) => amp * Math.sin((i / n) * Math.PI * 2 * periods));

const GESTURE: Record<string, (page: Page, cdp: CDPSession, at: { x: number; y: number }) => Promise<void>> = {
  pan: (_p, cdp, at) => wheels(cdp, at, [...sine(250, 40, 1.5)].map((dy) => ({ dx: dy * 0.6, dy }))),
  flick: (_p, cdp, at) => wheels(cdp, at, Array.from({ length: 160 }, (_, i) => ({ dx: 0, dy: 220 * Math.exp(-i / 35) }))),
  zoom: (_p, cdp, at) => wheels(cdp, at, sine(300, 9, 2).map((dy) => ({ dx: 0, dy, ctrl: true }))),
  fit: async (page) => {
    await page.locator('[data-testid=canvas-fit]').first().click();
    await sleep(900);
  }
};

async function launchApp(scene: string, desktop: string) {
  scene.startsWith('board') && seed(Number(scene.replace('board', '')));
  const userData = mkdtempSync(join(tmpdir(), 'fps-'));
  writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));
  const app = await _electron.launch({ executablePath: electronPath, args: [desktop, `--user-data-dir=${userData}`, `--remote-debugging-port=${DEBUG_PORT}`, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: '/tmp/fr' } });
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 600 && !page; i++) {
    page = app.context().pages().find((one) => one.url().startsWith('http://127.0.0.1'));
    page ?? (await sleep(500));
  }
  if (!page) {
    throw new Error('no editor page');
  }
  page.setDefaultTimeout(240_000);
  await page.waitForTimeout(6000);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  let testid = scene.startsWith('board') ? 'board-canvas' : 'pages-canvas';
  if (scene === 'editor') {
    await page.locator('[data-testid=design-mode]').click();
    await page.locator('[data-testid=canvas-frame]').first().waitFor({ timeout: 120_000 });
    testid = (await page.evaluate(() => document.querySelector('[data-testid=canvas-frame]')!.closest('.canvas')!.getAttribute('data-testid')!)) as string;
  }
  if (scene.startsWith('board')) {
    await page.locator('[data-testid=flows-mode]').click();
    await page.locator('[data-testid=boards-list]').waitFor();
    await page.locator('[data-testid=boards-list] >> text=Landing').first().click();
  }
  await page.locator(`[data-testid=${testid}]`).waitFor({ timeout: 60_000 });
  const openedAt = Date.now();
  await page.waitForTimeout(2000);
  await page.locator('[data-testid=canvas-fit]').first().click().catch(() => undefined);
  await page.waitForTimeout(SETTLE_MS);

  return { app, page, userData, testid, openedAt };
}

async function resize(app: Awaited<ReturnType<typeof launchApp>>['app'], page: Page) {
  if (SIZE !== 'studio') {
    return;
  }
  await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows().forEach((w) => (w.setBounds({ x: 0, y: 0, width: size.width, height: size.height }), w.maximize())), STUDIO);
  await page.waitForTimeout(1500);
}

const rows: Run[] = [];
type Run = { build: string; scene: string; gesture: string; load: number; ticks: number; domWrites: number; worldWrites: number; trace: ReturnType<typeof summarise>; layers: number; delay: { p50: number; p95: number } };

async function measure(page: Page, testid: string, scene: string, gesture: string, build: string): Promise<Run> {
  const load = loadavg()[0];
  const cdp = await page.context().newCDPSession(page);
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${DEBUG_PORT}`);
  await cdp.send('LayerTree.enable').catch(() => undefined);
  let layers = 0;
  cdp.on('LayerTree.layerTreeDidChange', (e: { layers?: unknown[] }) => (layers = e.layers?.length ?? layers));
  const box = (await page.locator(`[data-testid=${testid}]`).boundingBox())!;
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(at.x, at.y);
  await page.evaluate(RECORDER);
  await sleep(500);
  await browser.startTracing(browser.contexts()[0].pages()[0], { categories: TRACE_CATEGORIES.split(','), screenshots: false });
  await page.evaluate(() => ((window as any).__rec.ticks = (window as any).__rec.writes = (window as any).__rec.worldWrites = 0, performance.mark('feega-bench')));
  await sleep(100);
  await GESTURE[gesture](page, cdp, at);
  await sleep(200);
  const rec = (await page.evaluate(() => ((window as any).__rec.on = false, (window as any).__rec))) as Rec;
  const buffer = await browser.stopTracing();
  const events = eventsOf(buffer);
  process.env.KEEP_TRACE && writeFileSync(join(OUT, `${LABEL}-${scene}-${gesture}.trace.json`), buffer);
  const start = events.find((e) => e.name === 'feega-bench')?.ts ?? 0;
  const end = events.reduce((m, e) => Math.max(m, e.ts), 0);
  const trace = summarise(events, 'feega-bench', start, end);
  await browser.close().catch(() => undefined);

  return { build, scene, gesture, load, ticks: rec.ticks, domWrites: rec.writes, worldWrites: rec.worldWrites, trace, layers, delay: { p50: +quantile(rec.delays, 0.5).toFixed(1), p95: +quantile(rec.delays, 0.95).toFixed(1) } };
}

const STYLE = (rule: string) => `(() => { const s = document.createElement('style'); s.id = '__abl'; s.textContent = ${JSON.stringify(rule)}; document.head.append(s); })()`;
const UNSTYLE = `document.getElementById('__abl')?.remove()`;
const HOLD = `(() => { if (window.__abl) return; const o = window.requestAnimationFrame; const held = []; window.__abl = { o, held, anims: document.getAnimations().filter((a) => a.playState === 'running'), vids: [...document.querySelectorAll('video')].filter((v) => !v.paused) }; window.requestAnimationFrame = (cb) => (held.push(cb), -held.length); window.__abl.anims.forEach((a) => a.pause()); window.__abl.vids.forEach((v) => v.pause()); })()`;
const RELEASE = `(() => { const a = window.__abl; if (!a) return; window.requestAnimationFrame = a.o; a.held.splice(0).forEach((cb) => a.o.call(window, cb)); a.anims.forEach((x) => x.play()); a.vids.forEach((v) => v.play()); window.__abl = undefined; })()`;

type Ablation = { apply: (page: Page, cdp: CDPSession) => Promise<void>; revert: (page: Page, cdp: CDPSession) => Promise<void> };
const childFrames = (page: Page) => page.frames().filter((f) => f !== page.mainFrame());
const css = (rule: string): Ablation => ({ apply: async (page) => void (await page.evaluate(STYLE(rule))), revert: async (page) => void (await page.evaluate(UNSTYLE)) });
const ABLATIONS: Record<string, Ablation> = {
  d_overlays: css('.world > :not(.frame) { display: none !important; } .frame-label, .corner, .zoombar { display: none !important; } .canvas { background-image: none !important; }'),
  e_shadows: css('.frame { box-shadow: none !important; border-radius: 0 !important; contain: none !important; } .frame iframe, .frame .shot, .frame .card { border-radius: 0 !important; }'),
  f_world_layer: css('.world { will-change: auto !important; }'),
  f_frame_layers: css('.frame { will-change: transform !important; }'),
  c_short_frames: css('.frame iframe { height: 900px !important; } .frame { height: 900px !important; }'),
  g_dsf1: {
    apply: async (page, cdp) => {
      const size = (await page.evaluate(() => ({ w: innerWidth, h: innerHeight }))) as { w: number; h: number };
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: size.w, height: size.h, deviceScaleFactor: 1, mobile: false });
    },
    revert: async (_page, cdp) => void (await cdp.send('Emulation.clearDeviceMetricsOverride'))
  },
  b_pause_pages: {
    apply: async (page) => void (await Promise.all(childFrames(page).map((f) => f.evaluate(HOLD).catch(() => undefined)))),
    revert: async (page) => void (await Promise.all(childFrames(page).map((f) => f.evaluate(RELEASE).catch(() => undefined))))
  },
  h_hidden_iframes: {
    apply: async (page) => void (await page.evaluate(() => document.querySelectorAll('iframe:not(.shown)').forEach((f) => f.remove()))),
    revert: async () => undefined
  },
  a_blank_frames: {
    apply: async (page) => void (await page.evaluate(() => document.querySelectorAll('.frame iframe').forEach((f) => ((f as HTMLIFrameElement).srcdoc = '<!doctype html><body style="margin:0;background:#fff"></body>')))),
    revert: async () => undefined
  }
};

if (process.env.ABLATE) {
  const names = process.env.ABLATE.split(',');
  const [[build, dir]] = (process.env.BUILDS ?? `new=${DESKTOP}`).split(',').map((one) => one.split('=') as [string, string]);
  const scene = SCENES[0];
  const ctx = await launchApp(scene, dir);
  try {
    await resize(ctx.app, ctx.page);
    const size = await ctx.page.evaluate(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio, iframes: document.querySelectorAll('.frame iframe').length, frames: [...document.querySelectorAll('.frame')].map((f) => `${(f as HTMLElement).style.width}x${(f as HTMLElement).style.height}`) }));
    console.log(`[${LABEL}] window ${JSON.stringify(size)}`);
    const cdp = await ctx.page.context().newCDPSession(ctx.page);
    const once = async (label: string) => {
      for (const gesture of GESTURES) {
        const result = await measure(ctx.page, ctx.testid, scene, gesture, label).catch((error) => (console.log(`[${LABEL}] ${label} ${gesture} FAILED ${String(error).slice(0, 100)}`), null));
        if (!result) {
          continue;
        }
        rows.push(result);
        const t = result.ticks || 1;
        const c = result.trace.counts;
        console.log(`[${LABEL}] ${label} ${scene} ${gesture} load=${result.load.toFixed(0)} ticks=${result.ticks} per-tick: restyle=${(c.restyles / t).toFixed(2)} elems=${(c.restyledElements / t).toFixed(0)} layout=${(c.layouts / t).toFixed(2)} objs=${(c.layoutObjects / t).toFixed(0)} paint=${(c.paints / t).toFixed(2)} layerUp=${(c.layerUpdates / t).toFixed(2)} domWrites=${(result.domWrites / t).toFixed(1)} cpu(ms/tick) main=${(result.trace.cpuMs.main / t).toFixed(2)} comp=${(result.trace.cpuMs.compositor / t).toFixed(2)} raster=${(result.trace.cpuMs.raster / t).toFixed(2)} gpu=${(result.trace.cpuMs.gpu / t).toFixed(2)} frames=${(result.trace.cpuMs.frames / t).toFixed(2)} pages(restyle=${(result.trace.pages.restyles / t).toFixed(2)} elems=${(result.trace.pages.restyledElements / t).toFixed(0)} layout=${(result.trace.pages.layouts / t).toFixed(2)} scriptMs=${(result.trace.pages.ms / t).toFixed(2)}) layers=${result.layers} delay=${result.delay.p50}/${result.delay.p95}`);
      }
    };
    for (let round = 0; round < RUNS; round++) {
      for (const name of names) {
        const one = ABLATIONS[name];
        await once('base');
        await one.apply(ctx.page, cdp);
        await ctx.page.waitForTimeout(1500);
        await once(name);
        await one.revert(ctx.page, cdp);
        await ctx.page.waitForTimeout(1500);
      }
    }
  } finally {
    await ctx.app.close().catch(() => undefined);
    rmSync(ctx.userData, { recursive: true, force: true });
  }
  void build;
  process.exit(0);
}

const BUILDS = (process.env.BUILDS ?? `new=${DESKTOP}`).split(',').map((one) => one.split('=') as [string, string]);
for (const scene of SCENES) {
  for (let run = 0; run < RUNS; run++) {
    for (const [build, dir] of BUILDS) {
      const ctx = await launchApp(scene, dir);
      try {
        await resize(ctx.app, ctx.page);
        const samples = (process.env.OPEN_SAMPLES ?? '').split(',').filter(Boolean).map(Number);
        const plan = samples.length ? samples.flatMap((at) => GESTURES.map((gesture) => ({ at, gesture }))) : GESTURES.map((gesture) => ({ at: 0, gesture }));
        for (const { at, gesture } of plan) {
          at && (await ctx.page.waitForTimeout(Math.max(0, ctx.openedAt + at - Date.now())));
          const label = at ? `${build}_${at / 1000}s` : build;
          const result = await measure(ctx.page, ctx.testid, scene, gesture, label).catch((error) => (console.log(`[${LABEL}] ${label} ${scene} ${gesture} FAILED ${String(error).slice(0, 120)}`), null));
          if (!result) {
            continue;
          }
          rows.push(result);
          const t = result.ticks || 1;
          const c = result.trace.counts;
          console.log(`[${LABEL}] ${label} ${scene} ${gesture} load=${result.load.toFixed(0)} ticks=${result.ticks} per-tick: restyle=${(c.restyles / t).toFixed(2)} elems=${(c.restyledElements / t).toFixed(0)} layout=${(c.layouts / t).toFixed(2)} objs=${(c.layoutObjects / t).toFixed(0)} paint=${(c.paints / t).toFixed(2)} layerUp=${(c.layerUpdates / t).toFixed(2)} domWrites=${(result.domWrites / t).toFixed(1)} cpu(ms/tick) main=${(result.trace.cpuMs.main / t).toFixed(2)} comp=${(result.trace.cpuMs.compositor / t).toFixed(2)} raster=${(result.trace.cpuMs.raster / t).toFixed(2)} gpu=${(result.trace.cpuMs.gpu / t).toFixed(2)} frames=${(result.trace.cpuMs.frames / t).toFixed(2)} pages(restyle=${(result.trace.pages.restyles / t).toFixed(2)} elems=${(result.trace.pages.restyledElements / t).toFixed(0)} layout=${(result.trace.pages.layouts / t).toFixed(2)} scriptMs=${(result.trace.pages.ms / t).toFixed(2)}) layers=${result.layers} delay=${result.delay.p50}/${result.delay.p95}`);
        }
      } finally {
        await ctx.app.close().catch(() => undefined);
        rmSync(ctx.userData, { recursive: true, force: true });
      }
    }
  }
}

writeFileSync(join(OUT, `${LABEL}-${SCENES.join('+')}-${SIZE}.json`), JSON.stringify(rows, null, 1));
void execSync;
