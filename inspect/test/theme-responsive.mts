import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS ?? '/tmp/spv';
const TAG = process.env.TAG ?? 'run';
const PAGE_WAIT_MS = 90_000;
const SETTLE_MS = 2500;
const DEVICES = ['desktop', 'tablet', 'phone'];
const WIDTH_LABEL: Record<string, string> = { desktop: 'desktop width', tablet: 'tablet width', phone: 'mobile width' };
const LIGHT_BG = 'rgb(255, 255, 255)';
const DARK_BG = 'rgb(11, 16, 32)';
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(process.env.INSPECT_APP_ROOT!);
const { page } = panel;
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const inDevice = (device: string) => page.frameLocator(`[data-testid=pages-canvas] [data-key$="::${device}"] iframe`);
const pixel = (device: string) =>
  page.locator(`[data-testid=pages-canvas] [data-key$="::${device}"] img.shot`).first().evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const context = canvas.getContext('2d')!;
    context.drawImage(img, 0, 0);
    const [r, g, b] = context.getImageData(Math.floor(img.naturalWidth / 2), Math.floor(img.naturalHeight * 0.9), 1, 1).data;

    return `rgb(${r}, ${g}, ${b})`;
  });
const CANVAS_RIGHT_PX = 1090;
const allVisible = async () => {
  for (let turn = 0; turn < 5; turn++) {
    const box = await page.locator('[data-testid="canvas-frame"][data-key$="::phone"]').boundingBox();
    if (box && box.x + box.width < CANVAS_RIGHT_PX) {
      return;
    }
    await page.mouse.move(714, 420);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, 120);
    await page.keyboard.up('Control');
    await page.waitForTimeout(800);
  }
};
const SNAP_WAIT_MS = 30_000;
const becomes = async (device: string, expected: string) => {
  const until = Date.now() + SNAP_WAIT_MS;
  while (Date.now() < until && (await pixel(device)) !== expected) {
    await page.waitForTimeout(500);
  }
  assert.equal(await pixel(device), expected, `${device} snapshot is ${expected}`);
};
const hasFrame = (device: string) => page.locator(`[data-testid=pages-canvas] [data-key$="::${device}"] iframe`).count();
const read = (device: string) =>
  inDevice(device)
    .locator('body')
    .evaluate((body) => ({ bg: getComputedStyle(body).backgroundColor, width: window.innerWidth, label: getComputedStyle(body.querySelector('.where')!, '::after').content }));

await page.locator('[data-testid="layers-tab"]').click();
await page.locator('[data-testid="page-row"][data-route="/theme"]').click();
await page.waitForFunction(() => document.querySelector('[data-testid="canvas-frame"] iframe[data-ready="true"]'), undefined, { timeout: PAGE_WAIT_MS });
await page.mouse.click(714, 120);
await page.mouse.move(714, 420);
await page.keyboard.down('Control');
for (let step = 0; step < 2; step++) {
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(200);
}
await page.keyboard.up('Control');
await page.waitForTimeout(SETTLE_MS * 2);
await shot('fit');
console.log(await page.locator('[data-testid="canvas-frame"]').evaluateAll((all) => all.map((f) => [f.getAttribute('data-key'), f.querySelector('iframe')?.getAttribute('data-ready')])));
await page.waitForTimeout(SETTLE_MS);
await page.keyboard.press('0');
await page.waitForTimeout(SETTLE_MS);
assert.equal(await page.locator('[data-testid=app-frame]').count(), 0, 'no hidden page iframe');

const toScheme = async (label: string) => {
  const button = page.locator('[data-testid=scheme-button]');
  for (let turn = 0; turn < 3 && (await button.getAttribute('aria-label')) !== label; turn++) {
    await button.click();
    await page.waitForTimeout(400);
  }
  assert.equal(await button.getAttribute('aria-label'), label);
  await page.waitForTimeout(SETTLE_MS);
};

await toScheme('Light theme');
await allVisible();
await page.waitForTimeout(SETTLE_MS);
await shot('light');
for (const device of DEVICES) {
  if (!(await hasFrame(device))) {
    await becomes(device, LIGHT_BG);
    continue;
  }
  const seen = await read(device);
  console.log('light', device, seen);
  assert.equal(seen.bg, LIGHT_BG, `${device} is light`);
  assert.ok(seen.label.includes(WIDTH_LABEL[device]), `${device} applies its own media query, saw ${seen.label}`);
}

await toScheme('Dark theme');
await allVisible();
await page.waitForTimeout(SETTLE_MS);
await shot('dark');
for (const device of DEVICES) {
  if (!(await hasFrame(device))) {
    await becomes(device, DARK_BG);
    continue;
  }
  const seen = await read(device);
  console.log('dark', device, seen);
  assert.equal(seen.bg, DARK_BG, `${device} is dark`);
}

await toScheme('Light theme');
for (const device of DEVICES.filter((d) => d !== 'none')) {
  if (!(await hasFrame(device))) {
    continue;
  }
  assert.equal((await read(device)).bg, LIGHT_BG, `${device} is back to light`);
}
await allVisible();
await page.waitForTimeout(SETTLE_MS);
await shot('light-again');

await panel.close();
process.exit(0);
