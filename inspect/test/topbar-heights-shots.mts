import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { LIGHT, DARK, openPanel } from './harness.mts';

const OUT = process.env.SHOTS!;
const root = process.env.INSPECT_APP_ROOT!;
const CONTROL_H = 28;
const SEG_PAD = 2;
const TOLERANCE = 0.5;
const CONTROLS = '.logo, .menu, .icon, .modes, .segments, .address, .locale-pill, .review-trigger, .handoff-trigger, .avatar';
const SEGMENT_BUTTONS = '.modes button, .segments button';
mkdirSync(OUT, { recursive: true });

type Box = { name: string; top: number; height: number };
const failures: string[] = [];

for (const [name, theme] of [['dark', DARK], ['light', LIGHT]] as const) {
  const panel = await openPanel(root, theme);
  const { page } = panel;
  await page.locator('[data-testid=locale-switch]').waitFor({ timeout: 60000 });
  await page.waitForTimeout(3000);
  const bar = page.locator('[data-testid=toolbar]');

  const boxes = await page.evaluate(
    `(() => {
      const el = document.querySelector('[data-testid=toolbar]');
      const controls = ${JSON.stringify(CONTROLS)};
      const segments = ${JSON.stringify(SEGMENT_BUTTONS)};
      const bounds = el.getBoundingClientRect();
      const rects = [...el.querySelectorAll(controls)].map((e) => e.getBoundingClientRect());
      const names = [...el.querySelectorAll(controls)].map((e) => String(e.className).split(' ')[0] || e.tagName);
      const mapped = (list, labels) => list.map((r, i) => ({ name: labels[i], top: r.top, height: r.height }));
      const inner = [...el.querySelectorAll(segments)];
      return {
        centre: bounds.top + bounds.height / 2,
        controls: mapped(rects, names),
        segments: mapped(inner.map((e) => e.getBoundingClientRect()), inner.map((e) => String(e.className).split(' ')[0] || e.tagName))
      };
    })()`
  ) as { centre: number; controls: Box[]; segments: Box[] };

  for (const box of boxes.controls) {
    const centre = box.top + box.height / 2;
    if (Math.abs(box.height - CONTROL_H) > TOLERANCE || Math.abs(centre - boxes.centre) > TOLERANCE) {
      failures.push(`${name} ${box.name}: height ${box.height}, centre ${centre} vs ${boxes.centre}`);
    }
  }
  for (const box of boxes.segments) {
    if (Math.abs(box.height - (CONTROL_H - 2 * SEG_PAD)) > TOLERANCE) {
      failures.push(`${name} segment ${box.name}: height ${box.height}`);
    }
  }
  console.log(name, boxes.controls.length, 'controls', boxes.segments.length, 'segment buttons');

  for (const [scale, factor] of [['css', '1x'], ['device', '2x']] as const) {
    await bar.screenshot({ path: join(OUT, `${process.env.PHASE ?? 'after'}-${name}-${factor}.png`), scale });
  }
  await panel.close();
}

if (failures.length) {
  console.log(failures.join('\n'));
  process.exit(1);
}
console.log('top bar heights ok');
