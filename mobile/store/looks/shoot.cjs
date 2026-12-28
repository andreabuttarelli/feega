const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { chromium } = require('playwright');
const sharp = require('sharp');

const [dist, out] = process.argv.slice(2);
const MOBILE = path.resolve(__dirname, '../..');
const ROUTE = path.join(MOBILE, 'app/looks.tsx');
const LOOKS = ['poster', 'stage', 'story'];
const SCENES = ['overlay', 'page', 'outside', 'problem', 'yes', 'no', 'confirm', 'details', 'end', 'loading', 'failed', 'work'];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.json': 'application/json' };
const SETTLE_MS = 2200;

const serve = (root) =>
  new Promise((resolve) => {
    const server = http.createServer((request, response) => {
      const asked = path.join(root, decodeURIComponent(request.url.split('?')[0]));
      const file = fs.existsSync(asked) && fs.statSync(asked).isFile() ? asked : path.join(root, 'index.html');
      response.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
      fs.createReadStream(file).pipe(response);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });

const source = () =>
  fs
    .readFileSync(path.join(__dirname, 'route.tsx'), 'utf8')
    .replaceAll("'../../../packages/", "'../../packages/")
    .replaceAll("'../../src/", "'../src/")
    .replace("'./fixtures'", "'../store/looks/fixtures'")
    .replace("'../../app/(tabs)/index'", "'./(tabs)/index'");

function build() {
  fs.writeFileSync(ROUTE, source());
  try {
    const run = spawnSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', dist], { cwd: MOBILE, stdio: 'inherit', env: { ...process.env, FEEGA_STORE_SHOTS: '1', FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', CI: '1' } });
    if (run.status !== 0) {
      throw new Error('export failed');
    }
  } finally {
    fs.rmSync(ROUTE, { force: true });
  }
}

async function sheet(look, files) {
  const tile = 300;
  const height = Math.round((tile * 844) / 390);
  const tiles = await Promise.all(files.map((file) => sharp(file).resize(tile, height).toBuffer()));
  const columns = 4;
  const rows = Math.ceil(tiles.length / columns);
  await sharp({ create: { width: tile * columns, height: height * rows, channels: 3, background: '#000' } })
    .composite(tiles.map((input, at) => ({ input, left: (at % columns) * tile, top: Math.floor(at / columns) * height })))
    .png()
    .toFile(path.join(out, `sheet-${look}.png`));
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  if (!process.env.SKIP_BUILD) {
    build();
  }

  const server = await serve(dist);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;

  try {
    for (const look of LOOKS) {
      const files = [];
      for (const scene of SCENES) {
        if (only && !only.includes(scene)) {
          continue;
        }

        const page = await context.newPage();
        page.on('pageerror', (error) => console.log('page error', scene, error.message.slice(0, 200)));
        await page.goto(`${base}/looks?look=${look}&scene=${scene}`);
        await page.waitForTimeout(SETTLE_MS);
        const file = path.join(out, `${look}-${scene}.png`);
        await page.screenshot({ path: file });
        files.push(file);
        await page.close();
      }
      await sheet(look, files);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main();
