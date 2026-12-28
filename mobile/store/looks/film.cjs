const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const [dist, out, look = 'poster'] = process.argv.slice(2);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png' };
const STEP_MS = 16;

const serve = () =>
  new Promise((resolve) => {
    const server = http.createServer((request, response) => {
      const asked = path.join(dist, decodeURIComponent(request.url.split('?')[0]));
      const file = fs.existsSync(asked) && fs.statSync(asked).isFile() ? asked : path.join(dist, 'index.html');
      response.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
      fs.createReadStream(file).pipe(response);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });

async function drag(page, fromX, toX, y, steps) {
  await page.mouse.move(fromX, y);
  await page.mouse.down();
  for (let at = 1; at <= steps; at++) {
    await page.mouse.move(fromX + ((toX - fromX) * at) / steps, y - Math.sin((at / steps) * Math.PI) * 6);
    await page.waitForTimeout(STEP_MS);
  }
  await page.waitForTimeout(350);
  await page.mouse.up();
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const server = await serve();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, recordVideo: { dir: out, size: { width: 390, height: 844 } } });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/looks?look=${look}&scene=play`);
  await page.waitForTimeout(1800);
  await drag(page, 195, 20, 420, 34);
  await page.waitForTimeout(1300);
  await drag(page, 120, 330, 420, 34);
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Send the email' }).click();
  await page.waitForTimeout(1300);
  await page.getByRole('button', { name: 'Apply to the project' }).click();
  await page.waitForTimeout(1300);
  await drag(page, 120, 340, 420, 34);
  await page.waitForTimeout(2600);
  await context.close();
  await browser.close();
  server.close();
}

main();
