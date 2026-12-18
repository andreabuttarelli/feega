import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS ?? '/tmp/slug-height';
const PHASE = process.env.PHASE ?? 'run';
const ROUTES = (process.env.ROUTES ?? '/[doc=legal],/templates/[id=template],/templates/[slug=templatehub]').split(',');
const SETTLE_MS = Number(process.env.SETTLE_MS ?? 15_000);
const TOLERANCE_PX = 2;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(process.env.APP_ROOT!);
const { page } = panel;
if (process.env.DBG) {
  await page.evaluate(() => {
    (window as never as { __m: unknown[] }).__m = [];
    window.addEventListener('message', (e) => {
      if (e.data?.type === 'feega:painted' || e.data?.type === 'feega:height') {
        const at = [...document.querySelectorAll('iframe')].findIndex((f) => f.contentWindow === e.source);
        (window as never as { __m: unknown[] }).__m.push([at, e.data.type, e.data.documentHeight]);
      }
    });
  });
}

await page.locator('[data-testid="layers-tab"]').click();
await page.locator('[data-testid="pages"] [aria-expanded="false"] .tree-twist').evaluateAll((twists) => twists.forEach((t) => (t as HTMLElement).click()));
await page.waitForFunction(() => document.querySelectorAll('[data-testid="page-row"]').length > 1, undefined, { timeout: 120_000 });
await page.locator('[data-testid="pages"] [aria-expanded="false"] .tree-twist').evaluateAll((twists) => twists.forEach((t) => (t as HTMLElement).click()));

async function sizes() {
  const boxes = await page.locator('[data-testid="canvas-frame"]').evaluateAll((frames) => frames.map((f) => ({ key: f.getAttribute('data-key'), frame: parseFloat((f as HTMLElement).style.height), name: f.querySelector('iframe')!.getAttribute('name'), live: f.getAttribute('data-live'), ready: f.querySelector('iframe')!.getAttribute('data-ready'), n: f.querySelectorAll('iframe').length, w: (f.querySelector('iframe') as HTMLElement).style.width })));
  const out = [];
  for (const [i, box] of boxes.entries()) {
    const handle = await page.locator('[data-testid="canvas-frame"] iframe').nth(i).elementHandle();
    const inner = await handle!.contentFrame();
    const doc = inner ? await inner.evaluate(() => document.documentElement.scrollHeight).catch(() => -2) : -2;
    out.push({ ...box, doc });
  }

  return out;
}

let bad = 0;
for (const route of ROUTES) {
  await page.locator(`[data-testid="page-row"][data-route="${route}"]`).click();
  await page.locator('[data-testid="param-chip"]').waitFor({ timeout: 60_000 });
  await page.waitForTimeout(SETTLE_MS);
  const rows = await sizes();
  console.log(route, JSON.stringify(rows));
  process.env.DBG && console.log('MSGS', JSON.stringify(await page.evaluate(() => (window as never as { __m: unknown[] }).__m.slice(-40))));
  await page.screenshot({ path: join(SHOTS, `${PHASE}-${route.replace(/[^a-z]/gi, '_')}.png`) });
  for (const r of rows) {
    if (r.doc > 0 && Math.abs(r.frame - r.doc) > TOLERANCE_PX) {
      bad++;
      console.log('MISMATCH', route, r.key, r.frame, r.doc);
    }
  }
}
await panel.close();
assert.equal(bad, 0, `${bad} frames not at document height`);
