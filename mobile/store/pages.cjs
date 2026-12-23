const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = 'https://www.feega.app';
const SETTLE_MS = 3500;
const WIDTHS = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } };

const PAGES = [
  { name: 'agents', route: '/agents', before: 'one agent for every project' },
  { name: 'features', route: '/features', before: 'what Feega does' }
];

const dropAskButton = () => {
  for (const node of document.querySelectorAll('*')) {
    if (getComputedStyle(node).position === 'fixed' && /ask ai/i.test(node.textContent ?? '') && node.tagName !== 'BODY') {
      node.remove();
    }
  }
};

const dropClaim = () => {
  for (const node of document.querySelectorAll('p, div, span')) {
    if (node.children.length === 0 && /no model and no billing/i.test(node.textContent ?? '')) {
      node.style.display = 'none';
    }
  }
};

const dropCommand = () => {
  const same = (node) => /^\$? ?npx feega$/.test((node.textContent ?? '').replace(/\s+/g, ' ').trim());
  const boxes = [...document.querySelectorAll('div, button, code, pre, span')].filter(same);
  for (const node of boxes) {
    if (!boxes.includes(node.parentElement)) {
      node.style.display = 'none';
    }
  }
};

const rewriteTitle = (before) => {
  const title = document.querySelector('h1');
  if (title) {
    title.textContent = before;
  }
};

async function capture(out) {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();

  for (const [size, viewport] of Object.entries(WIDTHS)) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2, reducedMotion: 'reduce', extraHTTPHeaders: { DNT: '1' } });

    for (const { name, route, before } of PAGES) {
      const page = await context.newPage();
      await page.goto(`${SITE}${route}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(SETTLE_MS);
      await page.evaluate(dropAskButton);
      await page.evaluate(dropClaim);
      await page.evaluate(dropCommand);
      await page.screenshot({ path: path.join(out, `${name}-${size}-after.png`) });

      await page.evaluate(rewriteTitle, before);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(out, `${name}-${size}-before.png`) });
      await page.close();
    }

    await context.close();
  }

  await browser.close();
}

module.exports = { capture, PAGES };

if (require.main === module) {
  capture(process.argv[2]).then(() => console.log('pages done'));
}
