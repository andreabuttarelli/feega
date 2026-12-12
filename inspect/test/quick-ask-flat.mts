import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const TOLERANCE = 4;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(APP);
const { page, frame } = panel;
const field = page.locator('[data-testid=quick-ask-input]');

const click = async (index: number, shift: boolean) => {
  const box = (await frame.locator('section article').nth(index).boundingBox())!;
  const outer = (await page.locator('[data-testid=app-frame]').boundingBox())!;
  shift && (await page.keyboard.down('Shift'));
  await page.mouse.click(box.x + box.width / 2, box.y + 20);
  shift && (await page.keyboard.up('Shift'));
  void outer;
};

await click(2, false);
await field.waitFor({ timeout: 10_000 });
await page.waitForTimeout(800);
const pill = (await page.locator('[data-testid=quick-ask]').boundingBox())!;
const path = join(SHOTS, '12-flat.png');
await page.screenshot({ path, clip: { x: pill.x - 20, y: pill.y - 10, width: pill.width + 40, height: pill.height + 20 } });

const sample = execFileSync('python3', ['-c', `
import sys, json
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
w, h = im.size
scale = w / (${pill.width} + 40)
y = int((10 + 5) * scale)
xs = [int((20 + ${pill.width} * f) * scale) for f in (0.12, 0.3, 0.5, 0.7, 0.85)]
print(json.dumps([im.getpixel((x, y)) for x in xs]))
`, path], { encoding: 'utf8' });
const pixels = JSON.parse(sample) as number[][];
console.log('pixels', JSON.stringify(pixels));
for (let channel = 0; channel < 3; channel++) {
  const values = pixels.map((p) => p[channel]);
  assert.ok(Math.max(...values) - Math.min(...values) <= TOLERANCE, `channel ${channel} varies by more than ${TOLERANCE}: ${values}`);
}

await click(0, false);
await click(1, true);
await page.waitForTimeout(800);
await field.fill('make these cards the same height');
await page.waitForTimeout(300);
const mixed = (await page.locator('[data-testid=quick-ask]').boundingBox())!;
const mixedPath = join(SHOTS, '12b-mixed.png');
await page.screenshot({ path: mixedPath, clip: { x: mixed.x - 40, y: mixed.y - 20, width: mixed.width + 80, height: mixed.height + 80 } });
const mixedPixels = execFileSync('python3', ['-c', `
import sys, json
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
w, h = im.size
scale = w / (${mixed.width} + 80)
y = int((20 + 5) * scale)
xs = [int((40 + ${mixed.width} * f) * scale) for f in (0.12, 0.3, 0.5, 0.7, 0.85)]
print(json.dumps([im.getpixel((x, y)) for x in xs]))
`, mixedPath], { encoding: 'utf8' });
console.log('mixed pixels', mixedPixels.trim());
await panel.close();
process.exit(0);
