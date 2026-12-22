import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const OUT = process.env.SHOTS_DIR ?? join(tmpdir(), 'frame-height');
const LANDING = fileURLToPath(new URL('../../landing', import.meta.url));
const REPO = fileURLToPath(new URL('../../', import.meta.url));
const SHARED = ['packages', 'src', 'inspect'];
const SETTLE_MS = 6000;
const IDLE_MS = 3000;
const WITHIN_PX = 8;
const SETTLE_BUDGET_MS = 25_000;
const INFLATE_PX = Number(process.env.INFLATE_PX ?? 0);
const INFLATE_WAIT_MS = 8000;
const WHOLE_HEIGHT_PX = Number(process.env.WHOLE_HEIGHT_PX ?? 5200);
const ROUTES = (process.env.ROUTES ?? '/plugins,/,/pricing,/templates').split(',');
const DEVICES = ['desktop', 'phone'];

const scratch = mkdtempSync(join(tmpdir(), 'frame-height-'));
const root = join(scratch, 'landing');
mkdirSync(OUT, { recursive: true });
cpSync(LANDING, root, { recursive: true, filter: (from) => !from.includes('node_modules') && !from.includes('.svelte-kit') });
symlinkSync(join(LANDING, 'node_modules'), join(root, 'node_modules'));
SHARED.forEach((dir) => symlinkSync(join(REPO, dir), join(scratch, dir)));

const panel = await openPanel(root, DARK, undefined, undefined);
const { page } = panel;
await page.setViewportSize({ width: 3800, height: 2400 });
const frameOf = (route: string, device: string) => page.locator(`[data-testid=canvas-frame][data-key="${route}::${device}"]`);
const still = (name: string) => page.screenshot({ path: join(OUT, `${name}.png`) });

const CONTENT_BOTTOM = `(() => { let bottom = 0; for (const el of document.body.querySelectorAll('*')) { const s = getComputedStyle(el); if (s.position === 'fixed' || s.display === 'none' || s.visibility === 'hidden') continue; const r = el.getBoundingClientRect(); if (r.height === 0 && r.width === 0) continue; bottom = Math.max(bottom, r.bottom + scrollY); } return Math.round(bottom); })()`;

async function read(route: string, device: string) {
  const frame = frameOf(route, device);
  const height = await frame.evaluate((el) => parseFloat((el as HTMLElement).style.height)).catch(() => null);
  const inner = frame.locator('iframe.shown').first();
  const bottom = await inner
    .contentFrame()
    .locator('body')
    .evaluate((_b, code) => (0, eval)(code), CONTENT_BOTTOM)
    .catch(() => null);

  return { route, device, frame: height, content: bottom as number | null };
}

await page
  .locator('[data-testid=page-row]')
  .first()
  .waitFor({ timeout: 60_000 })
  .catch(async () => {
    await still('stuck');
    console.log((await page.locator('body').innerText()).slice(0, 600));
    process.exit(2);
  });
await page.waitForTimeout(SETTLE_MS);

const rows: Awaited<ReturnType<typeof read>>[] = [];
const near = (r: Awaited<ReturnType<typeof read>>) => r.frame !== null && r.content !== null && Math.abs(r.frame - r.content) <= WITHIN_PX;

async function settled(route: string, device: string) {
  const start = Date.now();
  let measured = await read(route, device);
  while (!near(measured) && Date.now() - start < SETTLE_BUDGET_MS) {
    await page.waitForTimeout(1000);
    measured = await read(route, device);
  }

  return measured;
}

for (const route of ROUTES) {
  const row = page.locator('[data-testid=page-row]').filter({ has: page.getByText(route === '/' ? '/' : route.slice(1), { exact: true }) }).first();
  await row.click();
  await frameOf(route, 'desktop').waitFor({ timeout: 60_000 });
  await page.waitForTimeout(IDLE_MS);
  if (INFLATE_PX > 0) {
    await frameOf(route, 'desktop').locator('iframe.shown').first().evaluate((el, px) => ((el as HTMLElement).style.height = `${px}px`), INFLATE_PX);
    await page.waitForTimeout(INFLATE_WAIT_MS);
    await still(`inflated-${route.replace(/\//g, '_') || 'home'}`);
  }
  for (const device of DEVICES) {
    const measured = await settled(route, device);
    rows.push(measured);
    console.log(JSON.stringify(measured));
  }
  await still(`focus-${route.replace(/\//g, '_') || 'home'}`);
  await page.setViewportSize({ width: 2400, height: WHOLE_HEIGHT_PX });
  await page.waitForTimeout(2500);
  await still(`whole-${route.replace(/\//g, '_') || 'home'}`);
}
const failures = rows.filter((r) => !near(r));
console.log(failures.length === 0 ? 'PASS' : `FAIL ${JSON.stringify(failures)}`);
process.exit(failures.length === 0 ? 0 : 1);
