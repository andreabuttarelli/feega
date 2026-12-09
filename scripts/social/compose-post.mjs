import { chromium } from '/Users/andreabuttarelli/Documents/GitHub/dazero/node_modules/playwright/index.mjs';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const FONTS = '/Users/andreabuttarelli/Documents/GitHub/dazero/static/fonts';
const CANVAS = { w: 1080, h: 1440 };
const RAW_SCALE = 2;
const FOCUS_FILL = 0.9;
const MAX_ZOOM = 2;
const MIN_BLEED = 60;
const AREA_GAP = 40;
const FOOTER_H = 130;
const EDGE_GAP = 36;
const MARK_LOBE = 'M61.87 142.25A57 57 0 1 1 136.13 142.25A69.5 69.5 0 0 0 61.87 142.25Z';
const MARK_TURNS = [0, 90, 180, 270];
const THEMES = { light: { bg: '#ffffff', ink: '#000000', sub: '#6b6b6b', edge: 'rgba(0,0,0,.14)', shadow: '0 30px 80px rgba(0,0,0,.22)' }, dark: { bg: '#000000', ink: '#ffffff', sub: '#9a9a9a', edge: 'rgba(255,255,255,.16)', shadow: '0 30px 80px rgba(0,0,0,.8)' } };

const [postsFile, ...only] = process.argv.slice(2);
if (!postsFile) {
  console.error('usage: node compose-post.mjs posts.json [out-name ...]');
  process.exit(1);
}

const base = dirname(resolve(postsFile));
const config = JSON.parse(readFileSync(postsFile, 'utf8'));
const posts = only.length ? config.posts.filter((p) => only.includes(p.out)) : config.posts;
const png = (file) => execFileSync('python3', ['-c', 'import sys;from PIL import Image;print(*Image.open(sys.argv[1]).size)', file]).toString().trim().split(' ').map(Number);

const layout = (post, rawW, rawH) => {
  const winW = rawW / RAW_SCALE;
  const winH = rawH / RAW_SCALE;
  const f = post.focus;
  const areaTop = post.areaTop ?? 470;
  const visibleH = CANVAS.h - areaTop - FOOTER_H;
  const fit = Math.min((CANVAS.w * FOCUS_FILL) / f.w, (visibleH - AREA_GAP) / f.h, MAX_ZOOM);
  const zoom = post.zoom ?? Math.max(fit, (CANVAS.w + MIN_BLEED * 2) / winW);
  let left = CANVAS.w / 2 - (f.x + f.w / 2) * zoom;
  const top = areaTop + AREA_GAP / 2 + (visibleH - AREA_GAP) / 2 - (f.y + f.h / 2) * zoom;
  const width = winW * zoom;
  const side = post.side ?? 'right';
  if (side === 'left') left = Math.min(left, -MIN_BLEED);
  if (side === 'left' && left + width < CANVAS.w - EDGE_GAP) left = Math.min(CANVAS.w - EDGE_GAP - width, -MIN_BLEED);
  if (side === 'right') left = Math.max(left, CANVAS.w - width + MIN_BLEED);
  if (side === 'right' && left + width < CANVAS.w + MIN_BLEED) left = CANVAS.w + MIN_BLEED - width;
  return { left, top, width, height: winH * zoom, areaTop };
};

const html = (post, raw, l) => {
  const t = THEMES[post.theme ?? 'dark'];
  const mark = MARK_TURNS.map((r) => `<path d="${MARK_LOBE}" transform="rotate(${r} 150 150)"/>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:BDO;font-weight:400;src:url(${pathToFileURL(FONTS + '/bdo-grotesk-Regular.woff2').href})}
*{box-sizing:border-box;margin:0}
body{width:${CANVAS.w}px;height:${CANVAS.h}px;background:${t.bg};position:relative;overflow:hidden;font-family:BDO,system-ui,sans-serif;color:${t.ink}}
h1{position:absolute;left:84px;top:96px;right:84px;font-size:${post.titleSize ?? 128}px;line-height:.95;letter-spacing:-0.04em;font-weight:400}
p{position:absolute;left:86px;right:84px;top:${post.subTop ?? 370}px;font-size:36px;line-height:1.25;letter-spacing:-0.04em;color:${t.sub}}
.stage{position:absolute;left:0;right:0;top:${l.areaTop}px;bottom:${FOOTER_H}px;overflow:hidden}
img{position:absolute;left:${l.left}px;top:${l.top - l.areaTop}px;width:${l.width}px;height:${l.height}px;border-radius:${Math.round(14 * (l.width / 1440))}px;box-shadow:0 0 0 1px ${t.edge},${t.shadow}}
.brand{position:absolute;left:84px;bottom:44px;display:flex;align-items:center;gap:10px;font-size:30px;letter-spacing:-0.04em;color:${t.ink}}
.brand svg{width:34px;height:34px;fill:currentColor}
</style></head><body><h1>${post.title}</h1><p>${post.sub}</p><div class="stage"><img src="${pathToFileURL(raw).href}"></div><div class="brand"><svg viewBox="0 0 300 300">${mark}</svg><span>feega</span></div></body></html>`;
};

mkdirSync(resolve(base, config.outDir), { recursive: true });
const tmp = mkdtempSync(resolve(tmpdir(), 'compose-post-'));
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: CANVAS.w, height: CANVAS.h }, deviceScaleFactor: 1 });

for (const post of posts) {
  const raw = resolve(base, config.rawDir, post.raw);
  const [rw, rh] = png(raw);
  const page = await ctx.newPage();
  const file = resolve(tmp, post.out + '.html');
  writeFileSync(file, html(post, raw, layout(post, rw, rh)));
  await page.goto(pathToFileURL(file).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('load');
  await page.waitForTimeout(400);
  const out = resolve(base, config.outDir, post.out + '.png');
  await page.screenshot({ path: out });
  await page.close();
  console.log(out);
}
await browser.close();
