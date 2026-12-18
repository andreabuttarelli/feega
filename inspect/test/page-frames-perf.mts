import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel, type Page } from './harness.mts';
import { PAINTED, ToView } from '../src/messages';

const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const OUT = process.env.SHOTS_DIR ?? join(tmpdir(), 'page-frames-perf');
const TAG = process.env.PERF_TAG ?? 'run';
const ROUTES = (process.env.ROUTES ?? '/pricing,/changelog,/download').split(',');
const SPARE = process.env.SPARE ?? '/about';
const NEXT = ['/next-a', '/next-b', '/next-c'];
const IDLE_MS = 6000;
const SLOW_SERVER_MS = 300;
const VITE_SEES_MS = 400;
const DEVICES = ['desktop', 'tablet', 'phone'];
const FRAME_WAIT_MS = 15_000;
const BETWEEN_MS = 2500;
const STALE_SHOT_MS = 120;

const section = (n: number) => `<section class="band"><h2>Section ${n}</h2><div class="grid">${Array.from({ length: 6 }, (_, i) => `<article><h3>Card ${n}.${i}</h3><p>Some copy that fills the card so the page has real layout work to do.</p><button>Choose</button></article>`).join('')}</div></section>`;
const pageOf = (title: string) => `<main><h1>${title}</h1>${Array.from({ length: 6 }, (_, i) => section(i)).join('')}</main><style>.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}article{padding:16px;border:1px solid #8884;border-radius:12px;box-shadow:0 8px 24px #0002}.band{padding:40px 24px}h1{font-size:64px}</style>`;

const root = process.env.APP_ROOT ?? mkdtempSync(join(tmpdir(), 'page-frames-'));
if (!process.env.APP_ROOT) {
  cpSync(SITE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
  for (const route of [...ROUTES, ...NEXT]) {
    mkdirSync(join(root, 'src/routes', route), { recursive: true });
    writeFileSync(join(root, 'src/routes', route, '+page.svelte'), pageOf(route.slice(1)));
  }
}

type Times = Record<string, number | null>;
type Probe = { __t: Times; __wrong: string[] };

const label = (route: string) => (route === '/' ? 'home' : route.slice(1));

async function visit(page: Page, route: string): Promise<Times & { wrong?: string[] }> {
  await page.evaluate(
    ({ route, devices, wait, debug }) => {
      const w = window as unknown as Probe;
      const times: Times = {};
      const wrong: string[] = [];
      const t0 = performance.now();
      devices.forEach((d) => ((times[`${d}.first`] = null), (times[`${d}.fresh`] = null), (times[`${d}.live`] = null)));
      w.__t = times;
      w.__wrong = wrong;
      const at = () => Math.round(performance.now() - t0);
      const keyOf = (target: EventTarget | null) => (target as HTMLElement | null)?.closest?.('[data-testid=canvas-frame]')?.getAttribute('data-key') ?? null;
      const mark = (name: string) => debug && times[name] === undefined && (times[name] = at());
      if (debug) {
        document.addEventListener('load', (e) => (e.target as HTMLElement).tagName === 'IFRAME' && keyOf(e.target)?.startsWith(`${route}::`) && mark(`${keyOf(e.target)!.split('::')[1]}.load`), true);
        window.addEventListener('message', (e) => {
          const frame = [...document.querySelectorAll('[data-testid=pages-canvas] iframe')].find((f) => (f as HTMLIFrameElement).contentWindow === e.source);
          const key = keyOf(frame ?? null);
          key?.startsWith(`${route}::`) && mark(`${key.split('::')[1]}.${String(e.data?.type ?? 'msg').replace('feega:', '')}`);
        });
      }
      const tick = () => {
        document.querySelectorAll('[data-testid=pages-canvas] [data-testid=canvas-frame]').forEach((el) => {
          const key = (el as HTMLElement).dataset.key ?? '';
          const shows = el.querySelector('img.shot') !== null || el.querySelector('iframe.shown') !== null;
          const swapped = document.querySelector(`[data-testid=canvas-frame][data-key^="${route}::"]`) !== null;
          if (swapped && shows && !key.startsWith(`${route}::`) && !wrong.includes(key)) {
            wrong.push(key);
          }
        });
        devices.forEach((d) => {
          const el = document.querySelector(`[data-testid=canvas-frame][data-key="${route}::${d}"]`);
          const img = (el?.querySelector('img.shot') ?? null) as HTMLImageElement | null;
          const pictured = img !== null && img.complete && img.naturalWidth > 0;
          const live = (el?.querySelector('iframe.shown') ?? null) !== null;
          if (debug && times[`${d}.iframe`] === undefined && el?.querySelector('iframe')) {
            times[`${d}.iframe`] = at();
          }
          if (debug && times[`${d}.ready`] === undefined && el?.querySelector('iframe[data-ready=true]')) {
            times[`${d}.ready`] = at();
          }
          if (times[`${d}.first`] === null && (pictured || live)) {
            const box = el!.getBoundingClientRect();
            const canvas = document.querySelector('[data-testid=pages-canvas]')!.getBoundingClientRect();
            times[`${d}.offscreen`] = box.left >= canvas.right || box.right <= canvas.left ? 1 : 0;
            times[`${d}.first`] = at();
          }
          if (times[`${d}.live`] === null && live) {
            times[`${d}.live`] = at();
          }
          if (times[`${d}.fresh`] === null && (live || (pictured && !img!.classList.contains('refreshing')))) {
            times[`${d}.fresh`] = at();
          }
        });
        if (w.__t === times && performance.now() - t0 < wait) {
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    },
    { route, devices: DEVICES, wait: FRAME_WAIT_MS, debug: Boolean(process.env.DEBUG_TIMES) }
  );
  await page.locator('[data-testid=page-row]', { hasText: label(route) }).first().click();
  await page.waitForFunction(() => Object.values((window as unknown as Probe).__t).every((v) => v !== null), undefined, { timeout: FRAME_WAIT_MS, polling: 50 }).catch(() => undefined);

  return page.evaluate(() => ({ ...(window as unknown as Probe).__t, wrong: (window as unknown as Probe).__wrong }));
}

async function solo(page: Page, url: string): Promise<number | null> {
  return page.evaluate(
    ({ url, wait, painted }) =>
      new Promise<number | null>((resolve) => {
        const frame = document.createElement('iframe');
        frame.style.cssText = 'position:fixed;left:0;top:0;width:1440px;height:900px;opacity:0;pointer-events:none';
        const t0 = performance.now();
        const done = (value: number | null) => (window.removeEventListener('message', heard), frame.remove(), resolve(value));
        const heard = (event: MessageEvent) => event.source === frame.contentWindow && event.data?.type === painted && done(Math.round(performance.now() - t0));
        window.addEventListener('message', heard);
        frame.addEventListener('load', () => done(Math.round(performance.now() - t0)), { once: true });
        setTimeout(() => done(null), wait);
        frame.src = url;
        document.body.appendChild(frame);
      }),
    { url, wait: FRAME_WAIT_MS, painted: PAINTED }
  );
}

async function staleThenFresh(page: Page, tell: (m: unknown) => unknown, route: string): Promise<{ stale: number | null; fresh: number | null }> {
  await page.waitForTimeout(IDLE_MS);
  writeFileSync(join(root, 'src/routes', route, '+page.svelte'), pageOf(`${label(route)} edited`));
  await page.waitForTimeout(VITE_SEES_MS);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: SLOW_SERVER_MS, downloadThroughput: -1, uploadThroughput: -1 });
  await tell({ kind: ToView.FilesChanged, files: [`src/routes${route}/+page.svelte`] });
  const t0 = Date.now();
  await page.locator('[data-testid=page-row]', { hasText: label(route) }).first().click();
  const badge = page.locator('[data-testid=pages-canvas] [data-testid=canvas-refreshing]').first();
  const seen = await badge.waitFor({ timeout: FRAME_WAIT_MS }).then(() => Date.now() - t0, () => null);
  await page.screenshot({ path: join(OUT, `${TAG}-stale.png`), scale: 'css' });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  const gone = await page.locator('[data-testid=pages-canvas] [data-testid=canvas-refreshing]').first().waitFor({ state: 'detached', timeout: FRAME_WAIT_MS }).then(() => Date.now() - t0, () => null);
  await page.waitForTimeout(BETWEEN_MS);
  await page.screenshot({ path: join(OUT, `${TAG}-fresh.png`) });

  return { stale: seen, fresh: gone };
}

mkdirSync(OUT, { recursive: true });
const panel = await openPanel(root, DARK, undefined, undefined, { opensOnFlows: true });
const { page } = panel;
await page.setViewportSize({ width: 1700, height: 1000 });
await Promise.all([...ROUTES, ...(process.env.APP_ROOT ? [] : NEXT), SPARE].map((route) => fetch(`${panel.url}${route}`).then((r) => r.text()).catch(() => undefined)));
await page.locator('[data-testid=page-row]').first().waitFor({ timeout: 60_000 });
await page.locator('[data-testid=page-row]', { hasText: label(SPARE) }).first().click();
await page.waitForTimeout(BETWEEN_MS * 2);

const rows: { route: string; kind: string; times: Times & { wrong?: string[] } }[] = [];
for (const route of ROUTES) {
  rows.push({ route, kind: 'cold', times: await visit(page, route) });
  await page.waitForTimeout(BETWEEN_MS);
  await page.screenshot({ path: join(OUT, `${TAG}-${label(route)}.png`) });
  await visit(page, SPARE);
  await page.waitForTimeout(BETWEEN_MS);
  rows.push({ route, kind: 'warm', times: await visit(page, route) });
  await page.waitForTimeout(BETWEEN_MS);
}
const nextShown = process.env.APP_ROOT ? [] : [NEXT[1]];
if (nextShown.length > 0) {
  await visit(page, NEXT[0]);
  await page.waitForTimeout(IDLE_MS);
  rows.push({ route: NEXT[1], kind: 'next', times: await visit(page, NEXT[1]) });
  await page.waitForTimeout(BETWEEN_MS);
}

const alone: Record<string, number | null> = {};
for (const route of [...ROUTES, ...nextShown]) {
  alone[route] = await solo(page, `${panel.url.replace(/\/$/, '')}${route}`);
}
const swr = process.env.STALE && nextShown.length > 0 ? await staleThenFresh(page, panel.reply, NEXT[2]) : null;

console.log(`RESULT ${TAG}`);
swr && console.log(`stale picture at ${swr.stale} ms, fresh at ${swr.fresh} ms`);
console.log(['kind', 'route', 'old-editor', ...DEVICES.flatMap((d) => [`${d}.first`, `${d}.fresh`, `${d}.live`]), 'wrong'].join('\t'));
rows.forEach((r) => process.env.DEBUG_TIMES && console.log(JSON.stringify(r.times)));
const shown = (r: (typeof rows)[number], d: string, at: string) => `${r.times[`${d}.${at}`]}${r.times[`${d}.offscreen`] ? '*' : ''}`;
rows.forEach((r) => console.log([r.kind, r.route, alone[r.route], ...DEVICES.flatMap((d) => [shown(r, d, 'first'), shown(r, d, 'fresh'), shown(r, d, 'live')]), (r.times.wrong ?? []).join(',')].join('\t')));
await panel.close();
process.exit(0);
