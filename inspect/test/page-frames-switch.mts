import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DARK, openPanel, type Page } from './harness.mts';

const OUT = process.env.SHOTS_DIR ?? join(tmpdir(), 'page-frames-switch');
const ROOT = process.env.APP_ROOT!;
const ROUTES = (process.env.ROUTES ?? '/pricing,/changelog,/download,/features,/agencies').split(',');
const ROUNDS = 3;
const QUICK_MS = 120;
const LAND_MS = 15_000;
const SETTLE_POLL_MS = 100;
const WATCH_MS = 40;
const LOAD_MS = 60_000;

const label = (route: string) => route.slice(1);

type Seen = { key: string; path: string };

async function shownFrames(page: Page): Promise<Seen[]> {
  const seen: Seen[] = [];
  for (const frame of page.frames()) {
    const element = await frame.frameElement().catch(() => null);
    const key = await element?.evaluate((el) => (el.classList.contains('shown') ? (el.closest('[data-testid=canvas-frame]')?.getAttribute('data-key') ?? null) : null)).catch(() => null);
    if (key) {
      seen.push({ key, path: new URL(frame.url()).pathname });
    }
  }

  return seen;
}

const landedOn = (seen: Seen[], route: string) => seen.length === 3 && seen.every((s) => s.path === route && s.key.startsWith(`${route}::`));

const wrongOf = (seen: Seen[]) => seen.filter((one) => one.key.split('::')[0] !== one.path);

async function watchWhile(page: Page, run: () => Promise<void>): Promise<Seen[]> {
  const wrong: Seen[] = [];
  let watching = true;
  const watcher = (async () => {
    while (watching) {
      wrong.push(...wrongOf(await shownFrames(page)));
      await page.waitForTimeout(WATCH_MS);
    }
  })();
  await run();
  watching = false;
  await watcher;

  return wrong;
}

mkdirSync(OUT, { recursive: true });
const panel = await openPanel(ROOT, DARK, undefined, undefined, { opensOnFlows: true });
const { page } = panel;
await page.setViewportSize({ width: 3800, height: 1100 });
await page.locator('[data-testid=page-row]').first().waitFor({ timeout: LOAD_MS });
const row = (route: string) => page.locator('[data-testid=page-row]', { hasText: label(route) }).first();

await row(ROUTES[0]).click();
await page.waitForTimeout(LAND_MS);

const wrong: Seen[] = [];
const settledMs: number[] = [];
const landed: { round: number; route: string; seen: Seen[] }[] = [];
for (let round = 1; round <= ROUNDS; round++) {
  const order = round % 2 === 0 ? [...ROUTES].reverse() : ROUTES;
  wrong.push(
    ...(await watchWhile(page, async () => {
      for (const route of order) {
        await row(route).click();
        await page.waitForTimeout(QUICK_MS);
      }
      const last = order[order.length - 1];
      const started = Date.now();
      while (Date.now() - started < LAND_MS && !landedOn(await shownFrames(page), last)) {
        await page.waitForTimeout(SETTLE_POLL_MS);
      }
      settledMs.push(Date.now() - started);
    }))
  );
  const last = order[order.length - 1];
  landed.push({ round, route: last, seen: await shownFrames(page) });
  await page.screenshot({ path: join(OUT, `switch-round${round}-${label(last)}.png`) });
}

console.log('RESULT switch');
landed.forEach((one) => console.log(`round ${one.round} ends on ${one.route}: ${one.seen.map((s) => `${s.key.split('::')[1]}=${s.path}`).join(' ')}`));
console.log(`all three on the last page after: ${settledMs.join(', ')} ms`);
console.log(`wrong page shown: ${wrong.length === 0 ? 'never' : JSON.stringify(wrong.slice(0, 10))}`);
const ok = wrong.length === 0 && landed.every((one) => landedOn(one.seen, one.route));
console.log(ok ? 'PASS' : 'FAIL');
await panel.close();
process.exit(ok ? 0 : 1);
