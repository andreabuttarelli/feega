process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS!;
const TAG = process.env.TAG ?? 'after';
const FRAMES = process.env.FRAMES === '1';
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(process.env.INSPECT_APP_ROOT!);
const { page } = panel;
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const canvas = page.locator('[data-testid=pages-canvas]');
const cards = () => page.evaluate(() => [...document.querySelectorAll('[data-testid=pages-canvas] [data-testid=canvas-frame]')].map((f) => { const r = f.getBoundingClientRect(); const i = f.querySelector('iframe'); const ir = i?.getBoundingClientRect(); return { key: f.getAttribute('data-key'), h: Math.round(r.height), w: Math.round(r.width), iframeH: ir ? Math.round(ir.height) : null, snap: f.getAttribute('data-snap'), live: f.getAttribute('data-live'), innerH: i?.contentWindow ? (i.contentWindow as Window).innerHeight : null }; }));
const log = (label: string, value: unknown) => console.log(label, JSON.stringify(value));
const choose = async (id: string) => {
  await page.locator('[data-testid=more-toggle]').click();
  await page.locator(`[data-testid=page-height-${id}]`).click();
  await page.waitForTimeout(2500);
};

await page.waitForTimeout(5000);
await canvas.waitFor({ timeout: 60000 });
await page.waitForTimeout(3000);
await shot('1-full');
log('full', await cards());

await page.locator('[data-testid=more-toggle]').click();
await page.waitForTimeout(400);
await shot('2-menu');
log('menu', await page.locator('[data-testid=more-menu]').innerText());
await page.keyboard.press('Escape');

for (const id of ['classic', 'device', 'full']) {
  await choose(id);
  await shot(`3-${id}`);
  log(id, await cards());
}

if (process.env.ONLY_FULL) {
  await panel.close();
  process.exit(0);
}

await choose('classic');
const inner = page.frameLocator('[data-testid=pages-canvas] iframe').first();
await inner.locator('h1').first().waitFor({ timeout: 30000 });
await page.keyboard.press('d');
await inner.locator('h1').first().click();
await page.waitForTimeout(1000);
await shot('4-selected');
const outline = () => page.evaluate(() => { const o = document.querySelector('[data-testid=pick-box], .pick-box, [data-testid=selection-box]'); return o ? o.getBoundingClientRect().toJSON() : null; });
const h1Rect = async () => inner.locator('h1').first().boundingBox();
log('selected-h1', await h1Rect());
log('outline-before', await outline());

await page.keyboard.press('i');
await page.waitForTimeout(300);
const box = (await h1Rect())!;
await page.mouse.move(box.x + 20, box.y + 40);
for (let i = 0; i < 6; i++) {
  await page.mouse.wheel(0, 80);
  await page.waitForTimeout(60);
}
await page.waitForTimeout(800);
await page.keyboard.press('d');
await page.waitForTimeout(1200);
await shot('5-inner-scroll');
log('scrolled-h1', await h1Rect());
log('outline-after', await outline());
log('scrollY', await page.evaluate(() => (document.querySelector('[data-testid=pages-canvas] iframe') as HTMLIFrameElement).contentWindow!.scrollY));

await page.reload();
await page.waitForTimeout(6000);
await shot('6-reload');
log('reload', await cards());

await page.locator('[data-testid=page-row]', { hasText: 'game' }).first().click();
await page.waitForTimeout(4000);
await shot('7-route-game');
log('game', await cards());
await choose('device');
await shot('8-game-device');
log('game-device', await cards());
await choose('classic');

await canvas.hover();
await page.keyboard.down('Control');
await page.mouse.wheel(0, -400);
await page.keyboard.up('Control');
await page.waitForTimeout(1500);
await shot('9-zoom');
log('zoomed', await cards());

const frameTimes = async (label: string) => {
  await canvas.hover();
  const result = await page.evaluate(async () => {
    const stamps: number[] = [];
    let on = true;
    const tick = (t: number) => { stamps.push(t); on && requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    await new Promise((r) => setTimeout(r, 4000));
    on = false;
    return stamps;
  });
  void result;
};
void frameTimes;

const measure = async (label: string) => {
  await canvas.hover();
  const stop = page.evaluate(() => new Promise<number[]>((resolve) => {
    const stamps: number[] = [];
    const tick = (t: number) => { stamps.push(t); stamps.length < 200 ? requestAnimationFrame(tick) : resolve(stamps); };
    requestAnimationFrame(tick);
  }));
  for (let i = 0; i < 120; i++) {
    await page.mouse.wheel(i % 40 < 20 ? 40 : -40, i % 40 < 20 ? 30 : -30);
    await page.waitForTimeout(12);
  }
  const stamps = await stop;
  const deltas = stamps.slice(1).map((t, i) => t - stamps[i]).slice(20);
  const sorted = [...deltas].sort((a, b) => a - b);
  log(`frames-${label}`, { mean: +(deltas.reduce((a, b) => a + b, 0) / deltas.length).toFixed(2), p95: +sorted[Math.floor(sorted.length * 0.95)].toFixed(2), max: +sorted.at(-1)!.toFixed(2), n: deltas.length });
};
await page.keyboard.press('0');
await page.waitForTimeout(800);
for (const round of [1, 2, 3]) {
  await choose('full');
  await page.keyboard.press('0');
  await page.waitForTimeout(800);
  await measure(`full-${round}`);
  await choose('classic');
  await page.keyboard.press('0');
  await page.waitForTimeout(800);
  await measure(`classic-${round}`);
}

await panel.close();
process.exit(0);
