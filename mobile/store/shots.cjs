const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const sharp = require('sharp');
const { capture, PROFILES } = require('./screens.cjs');

const [dist, work, out] = process.argv.slice(2);

const FONT = path.resolve(__dirname, '../assets/fonts/BdoGrotesk-Medium.ttf');

const SHOTS = [
  { name: 'chats', headline: 'your agents, on your phone' },
  { name: 'swipes', headline: 'yes or no, with a swipe' },
  { name: 'thread', headline: 'send a photo, get a change' },
  { name: 'diff', headline: 'see every change first' },
  { name: 'projects', headline: 'all your projects' },
  { name: 'start', headline: 'on your computer or in the cloud' }
];

const TARGETS = {
  phone: { canvas: { width: 1320, height: 2868 }, frameWidth: 1100, top: 480, border: 14, radius: 120, rainRows: 17, pixel: 11, font: 116, lift: 270 },
  tablet: { canvas: { width: 2064, height: 2752 }, frameWidth: 1700, top: 560, border: 16, radius: 72, rainRows: 15, pixel: 14, font: 140, lift: 310 }
};

const URI = (file) => `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;

const page = (target, image, headline) => `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Bdo;src:url(data:font/ttf;base64,${fs.readFileSync(FONT).toString('base64')});font-weight:500}
html,body{margin:0;background:#0a0a0a}
#c{position:relative;width:${target.canvas.width}px;height:${target.canvas.height}px;overflow:hidden;background:#0a0a0a}
canvas{position:absolute;left:0;top:0;image-rendering:pixelated}
h1{position:absolute;left:0;right:0;top:${target.top - target.lift}px;margin:0;padding:0 90px;text-align:center;font:500 ${target.font}px/1.02 Bdo,sans-serif;letter-spacing:-0.045em;color:#fff;text-wrap:balance}
.frame{position:absolute;left:${(target.canvas.width - target.frameWidth) / 2 - target.border}px;top:${target.top}px;width:${target.frameWidth}px;border:${target.border}px solid #26262a;border-radius:${target.radius}px;background:#0d0d0d;overflow:hidden;box-shadow:0 0 0 2px #3a3a40}
.frame img{display:block;width:100%}
</style><div id="c"><canvas id="rain"></canvas><h1>${headline}</h1><div class="frame"><img src="${image}"></div></div>
<script>
const SEED=31,COLORS=['#ff5100','#ff8a3d','#004dff','#0038a8','#001a66'],WHITE='#f0eee9';
const BAYER=[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];
const hash=(x,y,seed)=>{let h=Math.imul(x+374761393,668265263)^Math.imul(y+1274126177,2246822519)^Math.imul(seed+3266489917,374761393);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296};
const ramp=(t,x,y)=>{const c=Math.min(Math.max(t,0),.9999),s=c*(COLORS.length-1),i=Math.floor(s);return s-i>(BAYER[y&3][x&3]+.5)/16?COLORS[i+1]:COLORS[i]};
const P=${target.pixel},cols=Math.ceil(${target.canvas.width}/P),rows=${target.rainRows},frame=40;
const cv=document.getElementById('rain');cv.width=cols;cv.height=rows;cv.style.width=cols*P+'px';cv.style.height=rows*P+'px';
const ctx=cv.getContext('2d');
for(let x=0;x<cols;x++){if(hash(x,4,SEED)<.42)continue;
const speed=.45+hash(x,0,SEED)*.9,reach=rows*(.7+hash(x,3,SEED)*.3),tail=5+hash(x,2,SEED)*12,span=reach+tail,head=(hash(x,1,SEED)*span+frame*speed)%span;
const start=Math.max(0,Math.floor(head-tail)),end=Math.min(rows-1,Math.floor(Math.min(head,reach)));
for(let y=start;y<=end;y++){const behind=head-y,fade=Math.max(0,(y/reach-.52)/.48);if(fade>0&&hash(x,y,SEED+7)<fade*fade)continue;ctx.fillStyle=behind<1&&y<reach-2?WHITE:ramp(behind/tail+fade*.45,x,y);ctx.fillRect(x,y,1,1)}}
</script>`;

async function compose(browser, profile, name, headline, file) {
  const target = TARGETS[profile];
  const tab = await browser.newPage({ viewport: target.canvas, deviceScaleFactor: 1 });
  await tab.setContent(page(target, URI(path.join(work, `${profile}-${name}.png`)), headline));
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

(async () => {
  fs.mkdirSync(work, { recursive: true });
  const browser = await chromium.launch();

  for (const profile of Object.keys(PROFILES)) {
    await capture(dist, work, profile, null);
    const dir = path.join(out, profile === 'phone' ? 'iphone-6.9' : 'ipad-13');
    fs.mkdirSync(dir, { recursive: true });
    const files = [];

    for (const [at, shot] of SHOTS.entries()) {
      const file = path.join(dir, `${at + 1}-${shot.name}.png`);
      await compose(browser, profile, shot.name, shot.headline, file);
      files.push(file);
    }

    await sheet(profile, files, path.join(out, `contact-sheet-${profile}.png`));
  }

  await browser.close();
})();
