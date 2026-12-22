import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import sharp from 'sharp';

const DESKTOP = fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(DESKTOP + '/package.json')('electron');
const WORK = mkdtempSync(join(tmpdir(), 'ps-'));
const SCALE = 0.5;
const COLOUR_TOLERANCE = 12;
const TIMEOUT_MS = 90_000;

const FIXTURE = `<!doctype html><meta charset=utf-8><style>
body{margin:0;background:#fff}
header{position:fixed;top:0;left:0;right:0;height:60px;background:#ff0000;z-index:5}
.block{height:200px;margin:0}
#canvas{background:#00aa00}
#rise{background:#ff8800;animation:rise 600ms 100ms both}
@keyframes rise{from{opacity:0;transform:translateY(40px)}to{opacity:1;transform:none}}
#filler{height:11000px;background:#fff}
#end{background:#ffee00}
canvas,video{display:block;width:100%;height:200px}
</style><header></header>
<script src="https://us.i.posthog.com/static/array.js"></script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-1"></script>
<div style="height:60px"></div>
<canvas id=canvas class=block width=300 height=100></canvas>
<video id=video class=block muted autoplay playsinline></video>
<canvas id=gl class=block width=300 height=100></canvas>
<div id=rise class=block></div>
<div id=late class=block></div>
<div id=filler></div>
<div id=end class=block></div>
<script>
const c=document.getElementById('canvas').getContext('2d');c.fillStyle='#00aa00';c.fillRect(0,0,300,100);
const s=document.createElement('canvas');s.width=300;s.height=100;const sc=s.getContext('2d');
const paint=()=>{sc.fillStyle='#0000ff';sc.fillRect(0,0,300,100);requestAnimationFrame(paint)};paint();
const v=document.getElementById('video');v.srcObject=s.captureStream(30);v.play();
const g=document.getElementById('gl').getContext('webgl');g.clearColor(1,0,1,1);g.clear(g.COLOR_BUFFER_BIT);
setTimeout(()=>{const d=document.createElement('div');d.style.cssText='height:200px;background:#00ffff';document.getElementById('late').appendChild(d)},300);
alert('hello');confirm('sure');
fetch('/write',{method:'POST',body:'x'});navigator.sendBeacon('/write','x');
window.open('/popup');
const dl=document.createElement('a');dl.href='/file.bin';dl.download='f.bin';document.body.appendChild(dl);dl.click();
</script>`;

const ENTRY = `
const { app } = require('electron');
const http = require('node:http');
const { writeFileSync } = require('node:fs');
const { pageSnap } = require(${JSON.stringify(join(WORK, 'page-shot.cjs'))});
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.whenReady().then(async () => {
  let writes = 0;
  const windowsSeen = [];
  const server = http.createServer((req, res) => (req.method !== 'GET' && writes++, req.url === '/popup' && windowsSeen.push(1), res.setHeader('content-type', 'text/html'), res.end(${JSON.stringify(FIXTURE)})));
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  let peakMb = 0;
  const sampler = setInterval(() => (peakMb = Math.max(peakMb, ...app.getAppMetrics().filter((m) => m.type === 'Tab').map((m) => Math.round(m.memory.workingSetSize / 1024)))), 200);
  const snap = await pageSnap({ url, width: 1440, height: 900, scale: ${SCALE}, maxHeight: 15000, messages: [] });
  clearInterval(sampler);
  writeFileSync(${JSON.stringify(join(WORK, 'out.json'))}, JSON.stringify(snap ? { height: snap.height, capped: snap.capped, writes, popups: windowsSeen.length, windowsLeft: require('electron').BrowserWindow.getAllWindows().length, peakTabMb: peakMb } : null));
  snap && writeFileSync(${JSON.stringify(join(WORK, 'out.png'))}, Buffer.from(snap.png, 'base64'));
  app.exit(0);
});
`;

const PLACES = [
  { name: 'fixed header', y: 20, rgb: [255, 0, 0] },
  { name: 'canvas 2d', y: 160, rgb: [0, 170, 0] },
  { name: 'video', y: 360, rgb: [0, 0, 255] },
  { name: 'webgl', y: 560, rgb: [255, 0, 255] },
  { name: 'animation on load', y: 760, rgb: [255, 136, 0] },
  { name: 'added after hydration', y: 960, rgb: [0, 255, 255] },
  { name: 'past 10000 px', y: 12160, rgb: [255, 238, 0] }
];

await build({ entryPoints: [join(DESKTOP, 'src/main/page-shot.ts')], outfile: join(WORK, 'page-shot.cjs'), bundle: true, platform: 'node', format: 'cjs', external: ['electron'], logLevel: 'error' });
writeFileSync(join(WORK, 'main.cjs'), ENTRY);

try {
  execFileSync(electronPath, [join(WORK, 'main.cjs'), '--user-data-dir=' + join(WORK, 'user')], { timeout: TIMEOUT_MS, stdio: 'inherit', env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
  const meta = JSON.parse(readFileSync(join(WORK, 'out.json'), 'utf8'));
  if (!meta) {
    throw new Error('no picture');
  }
  const { data, info } = await sharp(join(WORK, 'out.png')).raw().toBuffer({ resolveWithObject: true });
  console.log(`picture ${info.width}x${info.height}, page ${meta.height}px, capped ${meta.capped}`);
  console.log(`writes ${meta.writes}, popups ${meta.popups}, windows left ${meta.windowsLeft}, peak tab memory ${meta.peakTabMb} MB`);
  let failed = meta.writes + meta.popups + meta.windowsLeft;
  for (const place of PLACES) {
    const x = Math.round(720 * SCALE);
    const y = Math.round(place.y * SCALE);
    const at = (y * info.width + x) * info.channels;
    const got = [data[at], data[at + 1], data[at + 2]];
    const close = place.rgb.every((v, i) => Math.abs(v - got[i]) <= COLOUR_TOLERANCE);
    console.log(`${close ? 'ok  ' : 'FAIL'} ${place.name} wanted ${place.rgb} got ${got}`);
    failed += close ? 0 : 1;
  }
  process.exitCode = failed ? 1 : 0;
} finally {
  rmSync(WORK, { recursive: true, force: true });
}
