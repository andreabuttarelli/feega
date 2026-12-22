import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const OUT = process.env.SHOTS_DIR ?? join(tmpdir(), 'swipe-card-proof');
const PORT = Number(process.env.PROOF_PORT ?? 5891);
const TOLERANCE = 8;
mkdirSync(OUT, { recursive: true });

const root = join(REPO, 'inspect/.proof-tmp');
rmSync(root, { recursive: true, force: true });
mkdirSync(root, { recursive: true });
const STAGE = '--ux-stage-color:#111;--ux-stage-dots:radial-gradient(rgba(255,255,255,.08) 1px,transparent 1px);--ux-stage-dot-size:18px';
const DARK = "@font-face{font-family:'BDO Grotesk';src:url('/site/fonts/bdo-grotesk-variable.woff2') format('woff2');font-weight:300 900}" + ':root{--vscode-editor-background:#1f1f1f;--vscode-foreground:#cccccc;--vscode-sideBar-background:#181818;--vscode-panel-border:#2b2b2b;--vscode-font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;--ui-hover:color-mix(in srgb,var(--ui-text) 8%,transparent);--ui-thumb:#5a5a5e;--ui-thumb-ink:#ffffff}';

writeFileSync(join(root, 'landing.html'), `<!doctype html><html><body style="margin:0;background:#111"><div class="site"><div id="app" style="${STAGE};width:520px;display:grid;grid-template-rows:auto 1fr;gap:10px"></div></div><script type="module" src="/landing.ts"></script></body></html>`);
writeFileSync(join(root, 'landing.ts'), `import '${REPO}landing/src/lib/site/theme/tokens.css';\nimport '${REPO}landing/src/lib/site/site.css';\nimport { mount } from 'svelte';\nimport Box from '${REPO}landing/src/lib/site/home-v3/UxReviewBox.svelte';\nmount(Box, { target: document.getElementById('app')! });\n`);
writeFileSync(join(root, 'editor.html'), `<!doctype html><html><head><style>${DARK}</style></head><body class="vscode-dark" style="margin:0;background:#111"><div id="app"></div><script type="module" src="/editor.ts"></script></body></html>`);
writeFileSync(
  join(root, 'editor.ts'),
  `import '${REPO}inspect/src/webview/theme.css';
import { mount } from 'svelte';
import Proof from './Proof.svelte';
mount(Proof, { target: document.getElementById('app')! });
`
);
writeFileSync(
  join(root, 'Proof.svelte'),
  `<script lang="ts">
  import SwipeCard from '${REPO}inspect/src/webview/SwipeCard.svelte';
  import { Tone } from '${REPO}inspect/src/webview/swipe-card';
  import { Scene } from '${REPO}packages/swipe-model/src/pixel-scene';
  const base = { chips: [] };
  const cards = [
    { scene: Scene.Sunset, seed: 'feega', color: '#ff5100', agent: 'ux agent', title: 'move the download CTA above the fold', chips: [{ label: '42% drop-off', tone: Tone.Orange }, { label: '3 -> 1 clicks', tone: Tone.Blue }], meta: ['ux agent', '/download'], pr: 'PR #143', tag: 'UI + data', summary: 'Pin the primary macOS button to the first screen and auto-detect Apple Silicon.', before: '3 clicks to dmg', after: '1 click direct', file: 'src/routes/download/+page.svelte', progress: 33, left: 3 },
    { scene: Scene.Rain, seed: 'qa-agent', color: '#2f6bff', agent: 'qa agent', title: 'guard empty release tags on changelog', chips: [{ label: '14% error rate', tone: Tone.Orange }, { label: '2 files', tone: Tone.Blue }], meta: ['qa agent', '/changelog'], pr: 'PR #144', tag: 'UI + data', summary: 'Handle missing tag metadata without throwing a 500 and render a fallback date.', before: '500 on empty tag', after: '0 errors in 200 runs', file: 'src/routes/changelog/+page.server.ts', progress: 33, left: 3 },
    { scene: Scene.Forge, seed: 'designer', color: '#ff5100', agent: 'designer', title: 'raise contrast on the pro trial button', chips: [{ label: '+22% trial clicks', tone: Tone.Blue }, { label: 'AA -> AAA', tone: Tone.Blue }], meta: ['designer', '/pricing'], pr: 'PR #145', tag: 'UI + data', summary: 'Switch the outlined Pro CTA to a high-contrast solid pill matching the hero hierarchy.', before: 'contrast 2.4:1', after: 'contrast 9.1:1', file: 'src/lib/site/pricing/Pricing.svelte', progress: 33, left: 3 }
  ];
  void base;
</script>

<div class="deck">
  {#each cards as view, index}
    <SwipeCard {view} yes="Apply changes" slot={index} />
  {/each}
</div>

<style>
  .deck { position: relative; width: 372px; height: 416px; margin: 44px 24px 56px; color: #fff; }
</style>
`
);

const server = await createServer({
  root,
  configFile: false,
  publicDir: join(REPO, 'landing/static'),
  plugins: [svelte()],
  server: { port: PORT, strictPort: true, fs: { strict: false } },
  logLevel: 'error'
});
await server.listen();

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
type Box = { x: number; y: number; width: number; height: number };

const shoot = async (name: string, page: string, at: Box | null): Promise<{ file: string; box: Box }> => {
  const tab = await context.newPage();
  await tab.goto(`http://localhost:${PORT}/${page}`);
  await tab.waitForSelector('.deck');
  await tab.evaluate(() => document.fonts.ready);
  if (at) {
    await tab.evaluate((box) => {
      const deck = document.querySelector('.deck') as HTMLElement;
      deck.style.position = 'absolute';
      deck.style.margin = '0';
      deck.style.left = `${box.x}px`;
      deck.style.top = `${box.y}px`;
    }, at);
  }
  await tab.waitForTimeout(1500);
  const box = (await tab.locator('.deck').first().boundingBox()) as Box;
  const clip = { x: Math.floor(box.x), y: Math.floor(box.y), width: 372, height: 440 };
  const file = join(OUT, `${name}.png`);
  await tab.screenshot({ path: file, clip });
  await tab.close();

  return { file, box };
};

const landingShot = await shoot('landing-card', 'landing.html', null);
const editorShot = await shoot('editor-card', 'editor.html', landingShot.box);
const landing = landingShot.file;
const editor = editorShot.file;

const compare = await context.newPage();
const toUrl = (file: string) => `data:image/png;base64,${readFileSync(file).toString('base64')}`;
const result = await compare.evaluate(
  async ({ a, b, tolerance }) => {
    const load = async (url: string) => {
      const image = await createImageBitmap(await (await fetch(url)).blob());
      const canvas = new OffscreenCanvas(image.width, image.height);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0);

      return ctx.getImageData(0, 0, image.width, image.height);
    };
    const one = await load(a);
    const two = await load(b);
    if (one.width !== two.width || one.height !== two.height) {
      return { size: [one.width, one.height, two.width, two.height], differing: -1, total: 0, strong: -1 };
    }
    let differing = 0;
    let strong = 0;
    let total = 0;
    for (let i = 0; i < one.data.length; i += 4) {
      const px = (i / 4) % one.width;
      const py = Math.floor(i / 4 / one.width);
      if (px < 14 || px >= one.width - 14 || py < 14 || py >= 410) {
        continue;
      }
      total += 1;
      const delta = Math.max(Math.abs(one.data[i] - two.data[i]), Math.abs(one.data[i + 1] - two.data[i + 1]), Math.abs(one.data[i + 2] - two.data[i + 2]));
      differing += delta > 0 ? 1 : 0;
      strong += delta > tolerance ? 1 : 0;
    }

    return { region: 'card interior', differing, strong, total };
  },
  { a: toUrl(landing), b: toUrl(editor), tolerance: TOLERANCE }
);

console.log(JSON.stringify(result));
console.log(landing, editor);
await browser.close();
await server.close();
rmSync(root, { recursive: true, force: true });
process.exit(0);
