import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';
import { writeSite } from './swarm-site.mts';

const OUT = process.env.OUT_DIR!;
const RECORD = process.env.RECORD === '1';
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;
const SNAP_TIMEOUT_MS = 150_000;
const RUN_TIMEOUT_MS = 90_000;
const root = mkdtempSync(join(tmpdir(), 'swarm-demo-'));
const frameDir = mkdtempSync(join(tmpdir(), 'swarm-frames-'));
mkdirSync(OUT, { recursive: true });
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));

writeSite(write);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const { page: browser } = await openPanel(root, DARK);
await browser.setViewportSize({ width: WIDTH, height: HEIGHT });
const cdp = await browser.context().newCDPSession(browser);
await cdp.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
const shots: { t: number; file: string }[] = [];
let counter = 0;
cdp.on('Page.screencastFrame', async (f: { data: string; metadata: { timestamp: number }; sessionId: number }) => {
  const file = join(frameDir, `${String(counter++).padStart(6, '0')}.jpg`);
  writeFileSync(file, Buffer.from(f.data, 'base64'));
  shots.push({ t: f.metadata.timestamp, file });
  await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => undefined);
});
const shot = (name: string) => browser.screenshot({ path: join(OUT, `${name}.png`) });

await sleep(4000);
await browser.locator('[data-testid=pages-tab]').click();
await browser.keyboard.press('g');
await browser.locator('[data-testid=pages-canvas]').waitFor();
await sleep(3000);
await browser.waitForFunction(() => [...document.querySelectorAll('[data-testid=canvas-frame]')].filter((f) => f.querySelector('.manual') === null).every((f) => f.getAttribute('data-snap') === 'true'), undefined, { timeout: SNAP_TIMEOUT_MS }).catch(() => console.log('SNAP TIMEOUT'));
await browser.locator('[data-testid=left-toggle]').click();
await browser.locator('[data-testid=bar-toggle]').click();
await sleep(800);
await browser.locator('[data-testid=canvas-fit]').click();
await sleep(1200);
await browser.mouse.move(WIDTH / 2, HEIGHT - 30);

if (RECORD) {
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: WIDTH, maxHeight: HEIGHT, everyNthFrame: 1 });
}
const startedAt = Date.now() / 1000;
await sleep(4500);
await shot('01-canvas');

const button = browser.locator('[data-testid=canvas-swarm]');
await button.hover();
await sleep(1200);
await button.click();
await sleep(5500);
await shot('02-prepared');
await sleep(6500);
await shot('03-running-a');
await sleep(6500);
await shot('04-running-b');
await sleep(6500);
await shot('05-running-c');
await browser.locator('[data-testid=swarm-panel]').waitFor({ timeout: RUN_TIMEOUT_MS });
await sleep(2500);
await shot('06-summary');
await sleep(5000);
const fix = browser.locator('[data-testid=swarm-fix]').first();
await fix.hover();
await sleep(1500);
await shot('07-fix-hover');
await sleep(2500);
const endedAt = Date.now() / 1000;

if (RECORD) {
  await cdp.send('Page.stopScreencast');
  await sleep(300);
  const kept = shots.filter((s) => s.t >= startedAt - 0.2 && s.t <= endedAt);
  const entries = kept.map((cur, i) => `file '${cur.file}'\nduration ${Math.max(0.001, (kept[i + 1]?.t ?? endedAt) - cur.t).toFixed(4)}`);
  entries.push(`file '${kept.at(-1)!.file}'`);
  writeFileSync(join(frameDir, 'list.txt'), entries.join('\n') + '\n');
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(frameDir, 'list.txt'), '-vf', `fps=${FPS},scale=1920:1080:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart', join(OUT, 'swarm-demo.mp4')], { stdio: 'inherit' });
  console.log('frames', kept.length, 'seconds', (endedAt - startedAt).toFixed(1));
}
rmSync(frameDir, { recursive: true, force: true });
console.log('done');
process.exit(0);
