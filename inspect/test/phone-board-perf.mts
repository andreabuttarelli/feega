import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPhone } from './phone-kit.mts';

const ITEMS = Number(process.env.ITEMS ?? 200);
const THROTTLE = Number(process.env.THROTTLE ?? 4);
const COLUMNS = 20;
const STEPS = 90;

const { panel, page, shot, tap, root } = await openPhone();

const dir = join(root, '.feega', 'boards', 'heavy');
mkdirSync(dir, { recursive: true });
const items = Array.from({ length: ITEMS }, (_, at) => ({ id: `n-${at}`, kind: 'text', x: (at % COLUMNS) * 320, y: Math.floor(at / COLUMNS) * 100, w: 280, h: 60, author: null, source: `n-${at}.txt` }));
writeFileSync(join(dir, 'board.json'), JSON.stringify({ title: 'heavy', items }));
for (const item of items) {
  writeFileSync(join(dir, item.source), `note ${item.id}`);
}

await page.evaluate("window.postMessage({kind: 'boards-changed'}, '*')");
await page.waitForTimeout(1500);
await tap(page.locator('[data-testid="phone-tab-boards"]'));
await page.locator('[data-testid="phone-project"]').waitFor();
await page.waitForTimeout(1500);
await tap(page.locator('[data-testid="project-item"]').first());
await page.locator('[data-testid="board-canvas"]').waitFor();
await page.waitForTimeout(2500);
await shot('perf-1-board');

const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });

const script = `(async () => {
  const root = document.querySelector('[data-testid="board-canvas"]');
  const fire = (type, id, x, y) => root.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true, isPrimary: id === 1, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const gaps = [];
  const scales = [];
  let last = await frame();
  fire('pointerdown', 1, 140, 500);
  fire('pointerdown', 2, 250, 500);
  for (let step = 1; step <= ${STEPS}; step++) {
    const wave = Math.sin((step / ${STEPS}) * Math.PI * 2);
    const spread = 55 + 40 * wave;
    fire('pointermove', 1, 195 - spread, 500 + 30 * wave);
    fire('pointermove', 2, 195 + spread, 500 + 30 * wave);
    const now = await frame();
    gaps.push(now - last);
    scales.push(Number(root.getAttribute('data-scale')));
    last = now;
  }
  fire('pointerup', 1, 100, 500);
  fire('pointerup', 2, 290, 500);
  gaps.sort((a, b) => a - b);
  const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  return JSON.stringify({ frames: gaps.length, meanMs: +mean.toFixed(1), p95Ms: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1), maxMs: +gaps[gaps.length - 1].toFixed(1), over20: gaps.filter((gap) => gap > 20).length, scaleFrom: +Math.min(...scales).toFixed(3), scaleTo: +Math.max(...scales).toFixed(3) });
})()`;

const result = await page.evaluate(script);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
const nodes = await page.locator('[data-testid="board-canvas"] .world *').count();
console.log(`items ${ITEMS} throttle ${THROTTLE}x dom nodes in world ${nodes} pinch`, result);
await shot('perf-2-after');

await panel.close();
process.exit(0);
