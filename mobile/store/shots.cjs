const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const sharp = require('sharp');
const { capture, PROFILES } = require('./screens.cjs');
const pages = require('./pages.cjs');

const [dist, work, out] = process.argv.slice(2);

const FONT = path.resolve(__dirname, '../assets/fonts/BdoGrotesk-Medium.ttf');
const PAPER = '#ece6d8';
const SKETCH_TILT = -2.5;

const Pixels = { Falling: 'falling', Rising: 'rising' };

const SHOTS = [
  { name: 'chats', headline: 'your agents, on your phone', pixels: Pixels.Falling },
  { name: 'swipes', headline: 'yes or no, with a swipe', pixels: Pixels.Rising },
  { name: 'thread', headline: 'send a photo, get a change', pixels: Pixels.Falling },
  { name: 'diff', headline: 'see every change first', pixels: Pixels.Rising },
  { name: 'projects', headline: 'all your projects', pixels: Pixels.Falling },
  { name: 'start', headline: 'on your computer or in the cloud', pixels: Pixels.Rising }
];

const TARGETS = {
  phone: { canvas: { width: 1320, height: 2868 }, frameWidth: 1045, top: 430, border: 14, radius: 118, pixel: 11, rows: 13, font: 108, lift: 265, bar: 54, barFont: 17 },
  tablet: { canvas: { width: 2064, height: 2752 }, frameWidth: 1700, top: 540, border: 16, radius: 72, pixel: 14, rows: 14, font: 140, lift: 300, bar: 24, barFont: 12 }
};

const URI = (file) => `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;

const statusBar = (target) => {
  const k = target.frameWidth / (target.canvas.width === 1320 ? 440 : 834);
  const h = target.bar * k;
  const f = target.barFont * k;

  return `<div class="bar" style="height:${h}px;padding:0 ${h * 0.55}px;font-size:${f}px"><span>9:41</span><svg height="${f}" viewBox="0 0 66 17" fill="#fff"><rect x="0" y="11" width="3" height="6" rx="1"/><rect x="5" y="8" width="3" height="9" rx="1"/><rect x="10" y="5" width="3" height="12" rx="1"/><rect x="15" y="1" width="3" height="16" rx="1"/><path d="M30 4.5a10 10 0 0 1 14 0l-1.6 1.7a7.6 7.6 0 0 0-10.8 0zM33.4 8a5.2 5.2 0 0 1 7.2 0L37 12.2z"/><rect x="48.5" y="1.5" width="16" height="13" rx="3.5" fill="none" stroke="#fff" stroke-opacity=".5"/><rect x="50.2" y="3.2" width="12.6" height="9.6" rx="2" fill="#fff"/></svg></div>`;
};

const rainScript = (target, mode) => `
const SEED=31,COLORS=['#ff5100','#ff8a3d','#004dff','#0038a8','#001a66'],WHITE='#f0eee9';
const BAYER=[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];
const hash=(x,y,seed)=>{let h=Math.imul(x+374761393,668265263)^Math.imul(y+1274126177,2246822519)^Math.imul(seed+3266489917,374761393);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296};
const ramp=(t,x,y)=>{const c=Math.min(Math.max(t,0),.9999),s=c*(COLORS.length-1),i=Math.floor(s);return s-i>(BAYER[y&3][x&3]+.5)/16?COLORS[i+1]:COLORS[i]};
const P=${target.pixel},cols=Math.ceil(${target.canvas.width}/P),rows=${mode === Pixels.Rising ? target.rows + 8 : target.rows},frame=${mode === Pixels.Rising ? 71 : 40};
const cv=document.getElementById('rain');cv.width=cols;cv.height=rows;cv.style.width=cols*P+'px';cv.style.height=rows*P+'px';
const ctx=cv.getContext('2d');
for(let x=0;x<cols;x++){if(hash(x,4,SEED)<.42)continue;
const speed=.45+hash(x,0,SEED)*.9,reach=rows*(.7+hash(x,3,SEED)*.3),tail=5+hash(x,2,SEED)*12,span=reach+tail,head=(hash(x,1,SEED)*span+frame*speed)%span;
const start=Math.max(0,Math.floor(head-tail)),end=Math.min(rows-1,Math.floor(Math.min(head,reach)));
for(let y=start;y<=end;y++){const behind=head-y,fade=Math.max(0,(y/reach-.52)/.48);if(fade>0&&hash(x,y,SEED+7)<fade*fade)continue;ctx.fillStyle=behind<1&&y<reach-2?WHITE:ramp(behind/tail+fade*.45,x,y);ctx.fillRect(x,y,1,1)}}`;

const page = (target, image, headline, mode) => `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Bdo;src:url(data:font/ttf;base64,${fs.readFileSync(FONT).toString('base64')});font-weight:500}
html,body{margin:0;background:#0a0a0a}
#c{position:relative;width:${target.canvas.width}px;height:${target.canvas.height}px;overflow:hidden;background:#0a0a0a}
canvas{position:absolute;left:0;${mode === Pixels.Rising ? 'bottom:0;transform:scaleY(-1)' : 'top:0'};image-rendering:pixelated}
h1{position:absolute;left:0;right:0;top:${target.top - target.lift}px;margin:0;padding:0 90px;text-align:center;font:500 ${target.font}px/1.02 Bdo,sans-serif;letter-spacing:-0.045em;color:#fff;text-wrap:balance}
.frame{position:absolute;left:${(target.canvas.width - target.frameWidth) / 2 - target.border}px;top:${target.top}px;width:${target.frameWidth}px;border:${target.border}px solid #26262a;border-radius:${target.radius}px;background:#0d0d0d;overflow:hidden;min-height:${target.canvas.height}px;box-shadow:0 0 0 2px #3a3a40}
.frame img{display:block;width:100%}
.bar{display:flex;align-items:center;justify-content:space-between;background:#0d0d0d;color:#fff;font:600 1em -apple-system,Helvetica,sans-serif;box-sizing:border-box}
.bar svg{width:auto}
</style><div id="c"><canvas id="rain"></canvas><h1>${headline}</h1><div class="frame">${statusBar(target)}<img src="${image}"></div></div>
<script>${rainScript(target, mode)}</script>`;

async function compose(browser, profile, shot, file) {
  const target = TARGETS[profile];
  const tab = await browser.newPage({ viewport: target.canvas, deviceScaleFactor: 1 });
  await tab.setContent(page(target, URI(path.join(work, `${profile}-${shot.name}.png`)), shot.headline, shot.pixels));
  await tab.waitForTimeout(300);
  const png = await tab.screenshot({ clip: { x: 0, y: 0, ...target.canvas } });
  await tab.close();
  await sharp(png).flatten({ background: '#0a0a0a' }).removeAlpha().png().toFile(file);
}

async function sheet(profile, files, file) {
  const tile = 440;
  const target = TARGETS[profile].canvas;
  const height = Math.round((tile * target.height) / target.width);
  const tiles = await Promise.all(files.map((each) => sharp(each).resize(tile, height).toBuffer()));
  await sharp({ create: { width: tile * 3, height: height * 2, channels: 3, background: '#000' } })
    .composite(tiles.map((input, at) => ({ input, left: (at % 3) * tile, top: Math.floor(at / 3) * height })))
    .png()
    .toFile(file);
}

const SKETCH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900"><defs><filter id="r"><feTurbulence baseFrequency="0.02" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="7"/></filter><radialGradient id="v" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></radialGradient></defs><rect width="1200" height="900" fill="${PAPER}"/><g filter="url(#r)" fill="none" stroke="#1d2433" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><rect x="70" y="60" width="1060" height="780" rx="18"/><circle cx="130" cy="115" r="22"/><path d="M175 115h60"/><path d="M420 115h70M530 115h70M640 115h70M750 115h70"/><rect x="940" y="92" width="150" height="46" rx="23" fill="#ff5100" fill-opacity=".8"/><path d="M250 270c30-70 50-70 70 0s40 70 70 0M430 230v90M430 260c30-40 70-40 70 0v60M530 260c30-40 70-40 70 0v60M630 300h80M780 230c-20 40-30 90-10 100 30-80 60-40 90-90M900 260v70M900 260c30-30 80-20 80 30s-50 40-80 20"/><path d="M270 400c40-18 80 18 120 0s80 18 120 0 80 18 120 0 80 18 120 0 80 18 120 0M330 450c40-18 80 18 120 0s80 18 120 0 80 18 120 0 80 18 120 0"/><rect x="380" y="510" width="440" height="70" rx="12"/><path d="M410 548h14M440 540l14 8-14 8M480 548h120"/><rect x="130" y="630" width="940" height="160" rx="12"/><path d="M400 630v160M820 630v160"/><rect x="430" y="660" width="360" height="100" rx="8"/><path d="M160 660h200M160 700h160M160 740h200M850 660h190M850 700h160"/></g><rect width="1200" height="900" fill="url(#v)"/></svg>`;

async function sketch(to) {
  await sharp(Buffer.from(SKETCH_SVG)).rotate(SKETCH_TILT, { background: PAPER }).png().toFile(to);
}

(async () => {
  fs.mkdirSync(work, { recursive: true });
  const site = path.join(work, 'pages');
  await pages.capture(site);
  const shown = path.join(dist, 'pages');
  fs.mkdirSync(shown, { recursive: true });
  for (const file of fs.readdirSync(site)) {
    fs.copyFileSync(path.join(site, file), path.join(shown, file));
  }
  await sketch(path.join(shown, 'sketch.png'));

  const browser = await chromium.launch();

  for (const profile of Object.keys(PROFILES)) {
    await capture(dist, work, profile, null);
    const dir = path.join(out, profile === 'phone' ? 'iphone-6.9' : 'ipad-13');
    fs.mkdirSync(dir, { recursive: true });
    const files = [];

    for (const [at, shot] of SHOTS.entries()) {
      const file = path.join(dir, `${at + 1}-${shot.name}.png`);
      await compose(browser, profile, shot, file);
      files.push(file);
    }

    await sheet(profile, files, path.join(work, `contact-sheet-${profile}.png`));
  }

  await browser.close();

  const both = await Promise.all(Object.keys(PROFILES).map((profile) => sharp(path.join(work, `contact-sheet-${profile}.png`)).toBuffer()));
  const sizes = await Promise.all(both.map((input) => sharp(input).metadata()));
  await sharp({ create: { width: sizes[0].width, height: sizes[0].height + sizes[1].height, channels: 3, background: '#000' } })
    .composite([{ input: both[0], top: 0, left: 0 }, { input: both[1], top: sizes[0].height, left: 0 }])
    .png()
    .toFile(path.join(out, 'contact-sheet.png'));
})();
