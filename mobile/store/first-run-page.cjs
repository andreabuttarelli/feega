const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const sharp = require('sharp');

const PHOTOS = path.resolve(__dirname, '../../landing/static/templates-assets/parallax-gallery');
const FONT = path.resolve(__dirname, '../assets/fonts');
const OUT = path.resolve(__dirname, '../assets/first-run');
const VIEW = { width: 720, height: 960 };
const SCALE = 1.5;
const QUALITY = 82;

const data = (file, mime) => `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
const photo = (name) => data(path.join(PHOTOS, `${name}.webp`), 'image/webp');

const PRODUCTS = [
  { photo: 'sneaker', name: 'Runner 02', price: '€ 160', at: '50% 50%' },
  { photo: 'tshirt', name: 'Heavy tee', price: '€ 55', at: '50% 40%' },
  { photo: 'perfume', name: 'Ambra, 50 ml', price: '€ 95', at: '50% 60%' },
  { photo: 'blue-athlete', name: 'Track set', price: '€ 140', at: '50% 20%' },
  { photo: 'motion-tech', name: 'Shell jacket', price: '€ 210', at: '50% 20%' },
  { photo: 'street-fashion', name: 'Wide trouser', price: '€ 120', at: '50% 60%' }
];

const grid = () =>
  `<section class="grid">${PRODUCTS.map((one) => `<figure><img src="${photo(one.photo)}" style="object-position:${one.at}"><figcaption><span>${one.name}</span><b>${one.price}</b></figcaption></figure>`).join('')}</section>`;

const PAGES = {
  before: () => `<header><strong>NOVE</strong><nav><a>Home</a><a>Shop</a><a>Lookbook</a><a>About</a><a>Cart (0)</a></nav></header>
<main class="intro"><h1>New Collection</h1><p>Discover our latest arrivals for the season. Clothing and accessories for every occasion.</p><a class="cta">View products</a></main>${grid()}`,
  after: () => `<header><strong>nove</strong><nav><a>shop</a><a>lookbook</a><a>journal</a><a>stores</a><a>bag 0</a></nav></header>
<main class="hero"><div><small>autumn collection</small><h1>colour,<br>worn<br>loud.</h1><a class="cta">Shop the collection</a></div><img src="${photo('orange-jacket')}"></main>
<div class="row"><h2>new in</h2><a>see all 48</a></div>${grid()}`
};

const BASE = `@font-face{font-family:Bdo;font-weight:500;src:url(${data(path.join(FONT, 'BdoGrotesk-Medium.ttf'), 'font/ttf')})}
@font-face{font-family:Bdo;font-weight:600;src:url(${data(path.join(FONT, 'BdoGrotesk-Semibold.ttf'), 'font/ttf')})}
*{box-sizing:border-box;margin:0}body{width:720px;overflow:hidden}a{white-space:nowrap}
header{display:flex;justify-content:space-between;align-items:center;height:76px;padding:0 32px}
nav{display:flex;gap:28px}figure img{display:block;width:100%;object-fit:cover}
.grid{display:grid;grid-template-columns:repeat(3,1fr)}figcaption{display:flex;justify-content:space-between}`;

const LOOKS = {
  before: `body{background:#fff;color:#333;font-family:Arial,Helvetica,sans-serif}
header{border-bottom:1px solid #ddd;font-size:17px}header strong{font-size:24px;letter-spacing:3px}
.intro{text-align:center;padding:56px 90px 48px}h1{font-size:36px;font-weight:400}p{margin:14px 0 24px;font-size:18px;line-height:1.5;color:#777}
.cta{display:inline-block;padding:12px 26px;border:1px solid #2b5fd9;border-radius:4px;color:#2b5fd9;font-size:16px}
.grid{gap:20px;padding:0 32px}figure{border:1px solid #e2e2e2;padding:10px}figure img{height:230px}figcaption{padding-top:10px;font-size:15px}figcaption b{font-weight:400;color:#777}`,
  after: `body{background:#f3eee4;color:#14120f;font-family:Bdo,sans-serif;font-weight:500}
header{font-size:19px}header strong{font-size:40px;font-weight:600;letter-spacing:-2px}
.hero{display:grid;grid-template-columns:366px 1fr;height:390px}.hero div{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;padding:0 0 0 32px}
.hero img{width:100%;height:390px;object-fit:cover;object-position:50% 0}
small{font-size:18px;opacity:.6}h1{font-size:92px;line-height:.9;font-weight:600;letter-spacing:-5px;margin:12px 0 22px}
.cta{padding:18px 28px;border-radius:99px;background:#ff5100;color:#fff;font-size:20px;font-weight:600}
.row{display:flex;justify-content:space-between;align-items:baseline;padding:30px 32px 16px}h2{font-size:40px;letter-spacing:-1.5px;font-weight:600}.row a{font-size:18px;text-decoration:underline}
.grid{gap:12px;padding:0 32px}figure img{height:260px;border-radius:12px}figcaption{padding:10px 0 20px;font-size:17px}`
};

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: SCALE });

  for (const [name, body] of Object.entries(PAGES)) {
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>${BASE}${LOOKS[name]}</style>${body()}`);
    await page.waitForTimeout(500);
    const png = await page.screenshot();
    await sharp(png).webp({ quality: QUALITY }).toFile(path.join(OUT, `${name}.webp`));
  }

  await browser.close();
}

main();
