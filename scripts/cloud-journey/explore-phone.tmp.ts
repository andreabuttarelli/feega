import { execFileSync } from 'node:child_process';
import { devices, webkit } from 'playwright';
import { MEMBER, authUrl, readState } from './offline-rig';

const state = readState();
const browser = await webkit.launch();
const context = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, hasTouch: true });
const page = await context.newPage();
const wait = (ms: number) => page.waitForTimeout(ms);
const shotTo = (name: string) => page.screenshot({ path: `/Volumes/TOSHIBA EXT/feega-agents/journey/shots/phone-${name}.png` });
await page.goto(await authUrl(state, MEMBER));
await wait(9000);
console.log('page ready');
console.log('body0', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 500));
await shotTo('0-open');
await page.getByRole('button', { name: /not now/i }).click({ timeout: 3000 }).catch(() => undefined);
await wait(3000);
await shotTo('1-after-intro');
console.log('frames', JSON.stringify(page.frames().map((f) => f.url())));
console.log('testids', JSON.stringify(await page.locator('[data-testid]').evaluateAll((n) => n.map((e) => e.getAttribute('data-testid')))));
console.log('buttons', JSON.stringify(await page.getByRole('button').evaluateAll((n) => n.map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim()).filter((t) => t && t.length < 40))));
const live = page.frames().filter((f) => f !== page.mainFrame() && !f.url().includes('not-found'))[0];
const box = await live?.locator('h1').first().boundingBox({ timeout: 20000 }).catch(() => null);
console.log('h1 box', JSON.stringify(box));
await page.getByTestId('phone-mode').click();
await wait(1500);
if (box) {
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await wait(2500);
  await shotTo('2-selected');
  console.log('testids2', JSON.stringify(await page.locator('[data-testid]').evaluateAll((n) => n.map((e) => e.getAttribute('data-testid')))));
  console.log('phone-testids', JSON.stringify(await page.locator('[data-testid^=phone-]').evaluateAll((n) => n.map((e) => `${e.getAttribute('data-testid')}:${(e.textContent ?? '').trim().slice(0, 20)}`))));
  console.log('buttons2', JSON.stringify(await page.getByRole('button').evaluateAll((n) => n.map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim()).filter((t) => t && t.length < 40))));
  console.log('labels2', JSON.stringify(await page.locator('[aria-label]').evaluateAll((n) => n.map((e) => e.getAttribute('aria-label')))));
}
git: {
  execFileSync('git', ['checkout', '--', '.'], { cwd: state.project });
}
await browser.close();
