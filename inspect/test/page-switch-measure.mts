import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DARK, openPanel, type Page } from './harness.mts';

const OUT = process.env.SHOTS_DIR ?? join(tmpdir(), 'page-switch');
const TAG = process.env.PERF_TAG ?? 'run';
const ROOT = process.env.APP_ROOT!;
const ROUTES = (process.env.ROUTES ?? '/pricing,/changelog,/download,/features').split(',');
const DEVICES = (process.env.DEVICES ?? 'desktop,phone').split(',');
const LOAD_MS = 90_000;
const LAND_MS = 20_000;
const IDLE_MS = 4000;
const SHOT_MS = 60;

type Marked = { frame: string; kept: boolean };
type Step = { from: string; to: string; kind: string; devices: Record<string, number | null>; allMs: number | null; kept: Marked[]; wrong: string[]; events: { t: number; what: string }[] };

const label = (route: string) => route.slice(1);

async function arm(page: Page, route: string) {
  await page.evaluate('window.__name = (f) => f');
  await page.evaluate(
    ({ route, devices }) => {
      const w = window as unknown as { __log: { t: number; what: string }[]; __t0: number; __done: Record<string, number | null>; __stop: boolean };
      w.__log = [];
      w.__t0 = performance.now();
      w.__done = Object.fromEntries(devices.map((d: string) => [d, null]));
      w.__stop = false;
      const at = () => Math.round((performance.now() - w.__t0) * 10) / 10;
      const log = (what: string) => w.__log.push({ t: at(), what });
      const orig = (window as unknown as { toHost: (m: unknown) => unknown; __wrapped?: boolean }).toHost;
      if (!(window as unknown as { __wrapped?: boolean }).__wrapped) {
        (window as unknown as { __wrapped?: boolean }).__wrapped = true;
        (window as unknown as { toHost: (m: unknown) => unknown }).toHost = (m: unknown) => {
          const kind = (m as { kind?: string }).kind;
          (window as unknown as { __log?: unknown[] }).__log && log(`toHost:${kind}`);
          return orig(m);
        };
        window.addEventListener('message', (e) => {
          if (!(window as unknown as { __log?: unknown[] }).__log) {
            return;
          }
          const d = e.data as { kind?: string; type?: string; path?: string; ok?: boolean };
          const frame = [...document.querySelectorAll('[data-testid=pages-canvas] iframe')].find((f) => (f as HTMLIFrameElement).contentWindow === e.source) as HTMLIFrameElement | undefined;
          const key = frame?.closest('[data-testid=canvas-frame]')?.getAttribute('data-key')?.split('::')[1] ?? '';
          if (e.source === window) {
            d?.kind && log(`fromHost:${d.kind}`);
            return;
          }
          d?.type && log(`frame:${key}:${String(d.type).replace('feega:', '')}${d.path ? `:${d.path}` : ''}${d.ok === false ? ':fail' : ''}`);
        });
        document.addEventListener('load', (e) => (e.target as HTMLElement).tagName === 'IFRAME' && log(`iframe-load:${(e.target as HTMLElement).closest('[data-testid=canvas-frame]')?.getAttribute('data-key') ?? `${(e.target as HTMLElement).dataset.testid}:${(e.target as HTMLIFrameElement).getAttribute('src')?.slice(0, 60)}`}`), true);
      }
      if (!(window as unknown as { __observing?: boolean }).__observing) {
        (window as unknown as { __observing?: boolean }).__observing = true;
        new PerformanceObserver((list) => list.getEntries().forEach((en) => w.__log.push({ t: Math.round((en.startTime - w.__t0) * 10) / 10, what: `panel-longtask:${Math.round(en.duration)}ms` }))).observe({ type: 'longtask' });
        new MutationObserver((records) => {
          if (!(window as unknown as { __log?: unknown[] }).__log) {
            return;
          }
          records.forEach((r) => {
            const el = r.target as HTMLElement;
            if (el.tagName !== 'IFRAME') {
              return;
            }
            const key = el.closest('[data-testid=canvas-frame]')?.getAttribute('data-key') ?? el.dataset.testid ?? '?';
            log(`attr:${key}:${r.attributeName}=${String(el.getAttribute(r.attributeName!)).slice(0, 40)}`);
          });
        }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-url', 'data-ready', 'class', 'src'] });
      }
      const tick = () => {
        devices.forEach((d: string) => {
          const el = document.querySelector(`[data-testid=canvas-frame][data-key="${route}::${d}"]`);
          const shown = el?.querySelector('iframe.shown') as HTMLIFrameElement | null;
          const url = (shown as HTMLIFrameElement | null)?.dataset.url ?? shown?.getAttribute('src') ?? '';
          if (w.__done[d] === null && shown && url.includes(route)) {
            w.__done[d] = at();
          }
        });
        if (!w.__stop) {
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    },
    { route, devices: DEVICES }
  );
}

async function mark(page: Page) {
  for (const frame of page.frames()) {
    await frame.evaluate('window.__name = (f) => f').catch(() => undefined);
    await frame
      .evaluate(() => {
        const w = window as unknown as { __feegaMark: number; __fl: { w: number; what: string }[]; __hooked?: boolean };
        w.__feegaMark = 1;
        w.__fl = [];
        if (w.__hooked) {
          return;
        }
        w.__hooked = true;
        const at = (what: string) => w.__fl.push({ w: performance.timeOrigin + performance.now(), what });
        window.addEventListener('message', (e) => e.data?.type && String(e.data.type).startsWith('feega:') && at(`recv:${e.data.type}${e.data.path ? `:${e.data.path}` : ''}`));
        ['pushState', 'replaceState'].forEach((fn) => {
          const orig = (history as unknown as Record<string, (...a: unknown[]) => void>)[fn];
          (history as unknown as Record<string, unknown>)[fn] = (...a: unknown[]) => (at(`${fn}:${String(a[2])}`), orig.apply(history, a));
        });
        window.addEventListener('popstate', () => at('popstate'));
        new PerformanceObserver((list) => list.getEntries().forEach((en) => at(`fetch:${(en as PerformanceResourceTiming).name.replace(location.origin, '').slice(0, 70)}:${Math.round(en.duration)}ms`))).observe({ type: 'resource' });
        new PerformanceObserver((list) => list.getEntries().forEach((en) => at(`paint:${en.name}`))).observe({ type: 'paint' });
        new PerformanceObserver((list) => list.getEntries().forEach((en) => w.__fl.push({ w: performance.timeOrigin + en.startTime, what: `longtask:${Math.round(en.duration)}ms` }))).observe({ type: 'longtask' });
      })
      .catch(() => undefined);
  }
}

async function inFrames(page: Page, wallZero: number): Promise<{ t: number; what: string }[]> {
  const out: { t: number; what: string }[] = [];
  for (const frame of page.frames()) {
    if (frame === page.mainFrame()) {
      continue;
    }
    const element = await frame.frameElement().catch(() => null);
    const key = (await element?.evaluate((el) => el.closest('[data-testid=canvas-frame]')?.getAttribute('data-key') ?? (el as HTMLElement).dataset.testid ?? '?').catch(() => '?')) ?? '?';
    const fl = await frame.evaluate(() => (window as unknown as { __fl?: { w: number; what: string }[] }).__fl ?? []).catch(() => []);
    fl.forEach((e) => out.push({ t: Math.round((e.w - wallZero) * 10) / 10, what: `in:${key.split('::')[1] ?? key}:${e.what}` }));
  }

  return out;
}

async function marks(page: Page): Promise<Marked[]> {
  const out: Marked[] = [];
  for (const frame of page.frames()) {
    if (frame === page.mainFrame()) {
      continue;
    }
    const element = await frame.frameElement().catch(() => null);
    const key = await element?.evaluate((el) => (el.closest('[data-testid=canvas-frame]')?.getAttribute('data-key') ?? '')).catch(() => '');
    const kept = await frame.evaluate(() => (window as unknown as { __feegaMark?: number }).__feegaMark === 1).catch(() => false);
    key && out.push({ frame: key, kept });
  }

  return out;
}

const reference: Record<string, string> = {};

async function contentOf(page: Page, route: string): Promise<Record<string, string>> {
  const found: Record<string, string> = {};
  for (const frame of page.frames()) {
    const element = await frame.frameElement().catch(() => null);
    const key = await element?.evaluate((el) => (el.classList.contains('shown') ? (el.closest('[data-testid=canvas-frame]')?.getAttribute('data-key') ?? '') : '')).catch(() => '');
    if (key?.startsWith(`${route}::`)) {
      found[key.split('::')[1]] = await frame.evaluate(() => `${location.pathname}|${(document.querySelector('h1')?.textContent ?? document.title).trim().slice(0, 60)}`).catch(() => 'unreadable');
    }
  }

  return found;
}

async function visit(page: Page, from: string, to: string, kind: string): Promise<Step> {
  await mark(page);
  if (process.env.HOVER_MS) {
    await page.locator('[data-testid=page-row]', { hasText: label(to) }).first().hover();
    await page.waitForTimeout(Number(process.env.HOVER_MS));
  }
  await arm(page, to);
  await page.locator('[data-testid=page-row]', { hasText: label(to) }).first().click();
  const started = Date.now();
  await page.waitForFunction(() => Object.values((window as unknown as { __done: Record<string, number | null> }).__done).every((v) => v !== null), undefined, { timeout: LAND_MS, polling: 20 }).catch(() => undefined);
  const took = Date.now() - started;
  await page.waitForTimeout(IDLE_MS);
  const result = await page.evaluate(() => {
    const w = window as unknown as { __log: { t: number; what: string }[]; __done: Record<string, number | null>; __stop: boolean; __t0: number };
    w.__stop = true;

    return { log: w.__log, done: w.__done, zero: performance.timeOrigin + w.__t0 };
  });
  result.log.push(...(await inFrames(page, result.zero)));
  result.log.sort((a, b) => a.t - b.t);
  const times = Object.values(result.done).filter((v): v is number => v !== null);
  const kept = (await marks(page)).filter((m) => m.frame.startsWith(`${to}::`));
  const shown = await contentOf(page, to);
  const known = (reference[to] ??= shown.desktop ?? '');
  const wrong = DEVICES.filter((d) => shown[d] !== known).map((d) => `${d}:${shown[d]}`);

  return { from, to, kind, devices: result.done, allMs: times.length === DEVICES.length ? Math.max(...times) : null, kept, events: result.log, wrong, ...{ tookMs: took } } as Step;
}

mkdirSync(OUT, { recursive: true });
const panel = await openPanel(ROOT, DARK, undefined, undefined, { opensOnFlows: true, attach: process.env.ATTACH });
const { page } = panel;
await page.setViewportSize({ width: 3800, height: 1100 });
await page.waitForTimeout(4000);
await page.evaluate("window.toHost({ kind: 'routes' })");
await page.locator('[data-testid=page-row]').first().waitFor({ timeout: LOAD_MS }).catch(async (error) => {
  await page.screenshot({ path: join(OUT, `${TAG}-noRows.png`) });
  console.log((await page.locator('body').innerText()).slice(0, 1500));
  throw error;
});
await Promise.all(ROUTES.map((route) => fetch(`${panel.url}${route}`).then((r) => r.text()).catch(() => undefined)));
await page.locator('[data-testid=page-row]', { hasText: label(ROUTES[0]) }).first().click();
await page.waitForTimeout(LAND_MS);
await page.screenshot({ path: join(OUT, `${TAG}-0-${label(ROUTES[0])}.png`) });

const steps: Step[] = [];
const order = [...ROUTES.slice(1), ROUTES[0], ...ROUTES.slice(1)];
let at = ROUTES[0];
for (let i = 0; i < order.length; i++) {
  const to = order[i];
  const kind = i < ROUTES.length - 1 ? 'cold' : 'warm';
  steps.push(await visit(page, at, to, kind));
  await page.screenshot({ path: join(OUT, `${TAG}-${i + 1}-${label(to)}.png`) });
  at = to;
}

writeFileSync(join(OUT, `${TAG}.json`), JSON.stringify(steps, null, 2));
console.log(`RESULT ${TAG}`);
console.log(['kind', 'from>to', ...DEVICES, 'all', 'documents kept', 'wrong content'].join('\t'));
steps.forEach((s) => console.log([s.kind, `${s.from}>${s.to}`, ...DEVICES.map((d) => s.devices[d]), s.allMs, s.kept.map((k) => `${k.frame.split('::')[1]}:${k.kept ? 'kept' : 'RELOADED'}`).join(' '), s.wrong.length === 0 ? 'ok' : s.wrong.join(',')].join('\t')));
await panel.close();
process.exit(0);
