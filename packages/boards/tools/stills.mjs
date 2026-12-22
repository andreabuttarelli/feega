import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { buildSync } from 'esbuild';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const STILLS = [
  { id: 'orb', w: 540, h: 675 },
  { id: 'bloom', w: 400, h: 503 },
  { id: 'ribbon-wide', w: 520, h: 381 },
  { id: 'wave-wide', w: 1200, h: 413 },
  { id: 'ribbon', w: 540, h: 675 },
  { id: 'sun', w: 416, h: 523 },
  { id: 'bloom-wide', w: 520, h: 381 },
  { id: 'mosaic-wide', w: 1000, h: 344 }
];
const QUALITY = 0.72;
const SETTLE_MS = 400;

const { text } = buildSync({ stdin: { contents: "import { watchPosts } from '../../source-map/src/post-shader.js'; window.watchPosts = watchPosts;", resolveDir: here('.') }, bundle: true, write: false, format: 'iife' }).outputFiles[0];
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1300, height: 800 }, reducedMotion: 'reduce', deviceScaleFactor: 1 });
await page.setContent('<body></body>');
await page.addScriptTag({ content: text });
const stills = {};
for (const { id, w, h } of STILLS) {
  stills[id] = await page.evaluate(
    async ({ id, w, h, quality, settle }) => {
      document.body.innerHTML = `<div style="position:relative;width:${w / 0.7}px;height:${h / 0.7}px"><canvas data-feega-shader="${id.replace('-wide', '')}" data-colour-1="#000000" data-colour-2="#ff0000" data-colour-3="#00ff00" data-colour-4="#0000ff" style="position:absolute;width:100%;height:100%"></canvas></div>`;
      window.watchPosts(window, document.body);
      await new Promise((done) => setTimeout(done, settle));

      return document.querySelector('canvas').toDataURL('image/webp', quality);
    },
    { id, w, h, quality: QUALITY, settle: SETTLE_MS }
  );
}
await browser.close();
writeFileSync(here('../../source-map/src/post-stills.js'), `export const STILLS = ${JSON.stringify(stills, null, 2)};\n`);
console.log(Object.entries(stills).map(([id, url]) => `${id} ${Math.round(url.length / 1024)}k`).join(', '));
