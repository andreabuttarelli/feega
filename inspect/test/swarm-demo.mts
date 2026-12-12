import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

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

const CSS = `
:global(body){margin:0;font-family:Inter,system-ui,sans-serif;background:#0b1020;color:#e8ecf7}
:global(a){color:inherit;text-decoration:none}
header{display:flex;align-items:center;gap:32px;padding:26px 56px;border-bottom:1px solid #222a44;font-size:22px}
header b{font-size:28px;margin-right:auto}
.cta{background:#ff6a1a;color:#fff;padding:12px 24px;border-radius:12px;border:0;font-size:20px;cursor:pointer}
.hero{padding:56px 56px 36px;font-size:26px}
.hero h1{font-size:64px;margin:0 0 20px;letter-spacing:-3px}
.cards{display:flex;gap:28px;padding:0 56px 40px}
.card{flex:1;background:#151c36;border-radius:20px;padding:36px;font-size:24px;height:120px}
.form{display:grid;gap:18px;max-width:560px;padding:0 56px}
.form input,.form textarea{padding:16px;border-radius:12px;border:1px solid #2c3558;background:#151c36;color:#fff;font-size:20px;font-family:inherit}
.msg{padding:0 56px;font-size:22px;margin-top:40px}
.bad{color:#ff9a55}
.ok{color:#7fa2ff}
@media (max-width:600px){
  header{flex-wrap:wrap;gap:10px 20px;padding:18px;font-size:16px}
  header b{width:100%;font-size:22px}
  .hero{padding:44px 18px}
  .hero h1{font-size:40px}
  .cards{flex-direction:column;padding:0 18px 40px}
  .form,.msg{padding:0 18px}
  .gap{height:520px}
  .msg{margin-top:0}
}
`;
const NAV = `<header><b>Northwind</b><a href="/pricing">Pricing</a><a href="/about">About</a><a href="/contact">Contact</a><a class="cta" href="/signup">Start free</a></header>`;
const page = (body: string) => `${NAV}\n${body}\n<style>${CSS}</style>`;
write('src/routes/+layout.svelte', `<script>\n  let { children } = $props();\n</script>\n{@render children()}`);
write('src/routes/+page.svelte', page(`<section class="hero"><h1>Launch in an afternoon</h1><p>Plan, ship and grow from one place.</p></section><div class="cards"><div class="card">Plan</div><div class="card">Ship</div><div class="card">Grow</div></div>`));
write('src/routes/pricing/+page.svelte', page(`<section class="hero"><h1>One plan</h1><p>For every team.</p></section><div class="gap" style="height:120px"></div><div class="cards"><div class="card">Starter · 12 a month</div><div class="card">Team · 39 a month</div></div><div style="padding:0 56px 40px"><a class="cta" href="/signup">Start free</a></div>`));
write('src/routes/about/+page.svelte', page(`<section class="hero"><h1>About us</h1><p>We build calm software.</p></section><div class="cards"><div class="card">Founded 2021</div><div class="card">Remote first</div></div>`));
write('src/routes/contact/+page.svelte', `<script>\n  let failed = $state(false);\n</script>\n` + page(`<section class="hero"><h1>Say hello</h1></section><form class="form" onsubmit={(e) => { e.preventDefault(); failed = true; }}><input name="name" placeholder="Name" /><input name="email" placeholder="Email" /><textarea name="message" placeholder="Message" rows="4"></textarea><button class="cta" type="submit">Send message</button></form><div class="gap" style="height:60px"></div>{#if failed}<p class="msg bad">Something went wrong. Try again later.</p>{/if}<div style="height:60px"></div>`));
write('src/routes/signup/+page.svelte', `<script>\n  let value = $state('');\n  let result = $state('');\n  const send = (e) => { e.preventDefault(); result = value.includes('@') ? 'ok' : 'bad'; };\n</script>\n` + page(`<section class="hero"><h1>Start free</h1></section><form class="form" onsubmit={send}><input name="email" placeholder="Email" bind:value /><button class="cta" type="submit">Create account</button></form><div class="gap" style="height:50px"></div>{#if result === 'ok'}<p class="msg ok">You are in. Check your inbox.</p>{/if}{#if result === 'bad'}<p class="msg bad">Use a valid email address.</p>{/if}<div style="height:80px"></div>`));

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
