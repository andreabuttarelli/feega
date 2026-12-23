const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const PROFILES = {
  phone: { view: { width: 440, height: 956 }, scale: 3 },
  tablet: { view: { width: 834, height: 1180 }, scale: 2 }
};
const SETTLE_MS = 1500;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.json': 'application/json' };

const serve = (dist) =>
  new Promise((resolve) => {
    const server = http.createServer((request, response) => {
      const asked = path.join(dist, decodeURIComponent(request.url.split('?')[0]));
      const file = fs.existsSync(asked) && fs.statSync(asked).isFile() ? asked : path.join(dist, 'index.html');
      response.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
      fs.createReadStream(file).pipe(response);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });

const settle = (page) => page.waitForTimeout(SETTLE_MS);

const SCREENS = {
  chats: async (page) => {
    await settle(page);
  },
  swipes: async (page, base) => {
    await page.goto(`${base}/swipes`);
    await settle(page);
    await page.waitForTimeout(SETTLE_MS);
  },
  thread: async (page, base) => {
    await page.goto(`${base}/thread/${encodeURIComponent('mac|sketch')}`);
    await settle(page);
  },
  diff: async (page, base) => {
    await page.goto(`${base}/thread/${encodeURIComponent('mac|hero')}`);
    await settle(page);
    await page.getByText('Changed 3 files').first().click();
    await settle(page);
  },
  projects: async (page, base) => {
    await page.goto(`${base}/projects`);
    await settle(page);
  },
  start: async (page) => {
    await settle(page);
    await page.getByLabel('Account').first().click();
    await settle(page);
    await page.evaluate(([from, to]) => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.textContent === from) {
          node.textContent = to;
        }
      }
    }, ['Plan managed on the web', 'Medium, 3,250 credits a month']);
  }
};

async function capture(dist, out, profileName, only) {
  const profile = PROFILES[profileName];
  const server = await serve(dist);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: profile.view, deviceScaleFactor: profile.scale });

  try {
    for (const [name, run] of Object.entries(SCREENS)) {
      if (only && !only.includes(name)) {
        continue;
      }

      const page = await context.newPage();
      await page.goto(base);
      await run(page, base, profileName);
      await page.screenshot({ path: path.join(out, `${profileName}-${name}.png`) });
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
}

module.exports = { capture, PROFILES };

if (require.main === module) {
  const [dist, out, profileName, ...only] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  capture(dist, out, profileName, only.length ? only : null).then(() => console.log('screens done'));
}
