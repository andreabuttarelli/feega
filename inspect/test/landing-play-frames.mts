import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SITE = fileURLToPath(new URL('../../landing', import.meta.url));
const OUT = process.env.SHOTS_DIR!;
const TAG = process.env.PERF_TAG ?? 'before';
const THROTTLE = Number(process.env.THROTTLE ?? 4);
const SCROLL_MS = Number(process.env.SCROLL_MS ?? 5000);
const WHEEL_STEP = 70;
const SETTLE_MS = 3000;
const READY_WAIT_MS = 180_000;
const BLANK_MIN_INK = 0.04;
const BLANK_RATIO = 0.3;
const FRAMES = join(OUT, `frames-${TAG}-x${THROTTLE}`);

rmSync(FRAMES, { recursive: true, force: true });
mkdirSync(FRAMES, { recursive: true });
const root = join(SITE, '..', 'landing-run');
rmSync(root, { recursive: true, force: true });
cpSync(SITE, root, { recursive: true, filter: (from) => !/node_modules|\.svelte-kit|\/e2e/.test(from) });
symlinkSync(join(SITE, 'node_modules'), join(root, 'node_modules'));

const { page, close } = await openPanel(root, DARK, undefined, undefined, { opensOnFlows: false });
await page.setViewportSize({ width: 1500, height: 900 });
await page.waitForFunction(() => document.querySelectorAll('[data-testid=canvas-frame] iframe[data-ready=true]').length > 0, undefined, { timeout: READY_WAIT_MS });
await page.locator('[data-testid=page-play]').click();
await page.locator('[data-testid=play-frame]').waitFor();
await page.waitForTimeout(SETTLE_MS);

const cdp = await page.context().newCDPSession(page);
const stamps: { i: number; t: number }[] = [];
let n = 0;
cdp.on('Page.screencastFrame', (e) => {
  const i = n++;
  writeFileSync(join(FRAMES, `f${String(i).padStart(4, '0')}.jpg`), Buffer.from(e.data, 'base64'));
  stamps.push({ i, t: e.metadata.timestamp! });
  void cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => undefined);
});
await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, everyNthFrame: 1, maxWidth: 1000, maxHeight: 620 });
const box = (await page.locator('[data-testid=play-frame]').boundingBox())!;
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
const t0 = Date.now();
while (Date.now() - t0 < SCROLL_MS) {
  await page.mouse.wheel(0, WHEEL_STEP);
  await page.waitForTimeout(16);
}
await page.waitForTimeout(500);
await cdp.send('Page.stopScreencast');
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
writeFileSync(join(FRAMES, 'stamps.json'), JSON.stringify(stamps));
const inked = await page.evaluate(async (files: string[]) => {
  const out: number[] = [];
  for (const b64 of files) {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${b64}`)).blob());
    const canvas = new OffscreenCanvas(100, 62);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0, 100, 62);
    const px = ctx.getImageData(0, 0, 100, 62).data;
    let lit = 0;
    for (let i = 0; i < px.length; i += 4) {
      px[i] + px[i + 1] + px[i + 2] > 90 && lit++;
    }
    out.push(lit / (px.length / 4));
  }
  return out;
}, stamps.map(({ i }) => readFileSync(join(FRAMES, `f${String(i).padStart(4, '0')}.jpg`)).toString('base64')));
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
const dips = inked.flatMap((v, i) => {
  const around = median(inked.slice(Math.max(0, i - 6), i + 7));
  return around > BLANK_MIN_INK && v < around * BLANK_RATIO ? [{ i, ink: +v.toFixed(3), around: +around.toFixed(3) }] : [];
});
writeFileSync(join(FRAMES, 'blank-dips.json'), JSON.stringify({ frames: n, dips }));
console.log('frames', n, 'blank dips', dips.length, JSON.stringify(dips.slice(0, 12)));
await close();
process.exit(0);
