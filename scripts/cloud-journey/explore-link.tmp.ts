import { chromium } from 'playwright';
import { MEMBER, authUrl, readState } from './offline-rig';

const state = readState();
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await page.goto(await authUrl(state, MEMBER));
await page.waitForTimeout(8000);
await page.getByRole('button', { name: /not now/i }).click({ timeout: 3000 }).catch(() => undefined);
await page.waitForTimeout(3000);
const frame = page.frames().filter((f) => f !== page.mainFrame() && !f.url().includes('not-found'))[0];
const box = await frame.locator('a').first().boundingBox({ timeout: 20000 });
if (!box) {
  throw new Error('no link');
}
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
await page.waitForTimeout(2500);
const text = await page.getByTestId('right-bar').innerText();
console.log('TAIL', text.replace(/\n+/g, ' | ').slice(-900));
console.log('ALLINPUTS', JSON.stringify(await page.getByTestId('right-bar').locator('input,select,textarea').evaluateAll((n) => n.map((e) => `${e.tagName}:${e.getAttribute('aria-label') ?? e.getAttribute('placeholder') ?? ''}`))));
const scopes = await page.getByTestId('right-bar').getByRole('button', { name: /All \.App-link/ }).count();
console.log('scope button count', scopes);
await browser.close();
