import { execFileSync } from 'node:child_process';
import { chromium, type Page } from 'playwright';
import { MEMBER, authUrl, readState } from './offline-rig';

const state = readState();
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
await page.goto(await authUrl(state, MEMBER));
await page.waitForTimeout(8000);
await page.getByRole('button', { name: /not now/i }).click({ timeout: 3000 }).catch(() => undefined);
await page.waitForTimeout(3000);
console.log('page ready');
const git = (...args: string[]) => execFileSync('git', args, { cwd: state.project, encoding: 'utf8' });
const diff = () => git('diff', '--unified=0').split('\n').filter((line) => /^[+-]/.test(line) && !/^(\+\+\+|---)/.test(line)).join('\n') || '(no change in source)';
const wait = (ms: number) => page.waitForTimeout(ms);
const frame = () => page.frames().filter((f) => f !== page.mainFrame() && !f.url().includes('not-found'))[0];
const pick = async (selector: string) => {
  const box = await frame().locator(selector).first().boundingBox({ timeout: 20000 });
  if (!box) {
    throw new Error(`no box ${selector}`);
  }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await wait(1500);
};
const typeInto = async (label: string, value: string) => {
  const field = page.getByTestId('right-bar').getByLabel(label, { exact: true }).first();
  await field.scrollIntoViewIfNeeded();
  await field.click();
  await page.keyboard.press('Meta+a');
  await page.keyboard.type(value);
  await page.keyboard.press('Enter');
  await wait(3000);
};
const held = async () => ({ preview: await page.getByTestId('impact-preview').count(), apply: await page.locator('[data-action=preview-apply]').allInnerTexts(), element: await page.locator('[data-action=preview-element]').count() });
const experiment = async (name: string, run: () => Promise<void>) => {
  console.log('start', name);
  git('checkout', '--', '.');
  console.log('reset done');
  await wait(2500);
  try {
    await run();
  } catch (error) {
    console.log(`!! ${name} threw ${String(error).split('\n')[0]}`);
  }
  console.log(`== ${name}\nheld ${JSON.stringify(await held())}\n${diff()}`);
};

const shotTo = (name: string) => page.screenshot({ path: `/Volumes/TOSHIBA EXT/feega-agents/journey/shots/explore-${name}.png` });
await experiment('link colour long wait', async () => {
  await pick('a');
  await typeInto('Fill hex', '#00ff00');
  await wait(8000);
  console.log('buttons', JSON.stringify(await page.getByRole('button').evaluateAll((n) => n.map((e) => (e.textContent ?? '').trim()).filter((t) => t && t.length < 40))));
  console.log('live a colour', await frame().locator('a').first().evaluate((e) => getComputedStyle(e).color));
  await shotTo('link-colour');
});
await experiment('link colour typed hex without hash + Tab', async () => {
  await pick('a');
  const field = page.getByTestId('right-bar').getByLabel('Fill hex', { exact: true }).first();
  await field.click();
  await page.keyboard.press('Meta+a');
  await page.keyboard.type('00ff00');
  await page.keyboard.press('Tab');
  await wait(6000);
  console.log('live a colour', await frame().locator('a').first().evaluate((e) => getComputedStyle(e).color));
});
await experiment('image src with Tab', async () => {
  await pick('img');
  const field = page.getByTestId('right-bar').getByLabel('src', { exact: true }).first();
  console.log('src value before', await field.inputValue());
  await field.click();
  await page.keyboard.press('Meta+a');
  await page.keyboard.type('https://example.com/pic.png');
  await page.keyboard.press('Tab');
  await wait(5000);
  console.log('live img src', await frame().locator('img').first().getAttribute('src'));
  await shotTo('image-src');
});
await experiment('image Replace button', async () => {
  await pick('img');
  const replace = page.getByTestId('right-bar').getByRole('button', { name: /replace/i }).first();
  console.log('replace count', await replace.count());
  const chooser = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
  await replace.click();
  const fc = await chooser;
  console.log('file chooser', Boolean(fc));
  if (fc) {
    await fc.setFiles({ name: 'journey.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
    await wait(5000);
  }
  await shotTo('image-replace');
});
await experiment('weight Light then Apply', async () => {
  await pick('h1');
  await page.getByTestId('right-bar').getByLabel('Weight', { exact: true }).first().click();
  await page.getByRole('option', { name: /Light/ }).first().click();
  await wait(3000);
  await page.locator('[data-action=preview-apply]').first().click();
  await wait(3000);
});
await experiment('undo after apply', async () => {
  await pick('h1');
  await typeInto('font-size', '44');
  await page.locator('[data-action=preview-apply]').first().click();
  await wait(3000);
  console.log('after apply:\n' + diff());
  await page.keyboard.press('Meta+z');
  await wait(3500);
});
await experiment('redo after apply+undo', async () => {
  await pick('h1');
  await typeInto('font-size', '44');
  await page.locator('[data-action=preview-apply]').first().click();
  await wait(3000);
  await page.keyboard.press('Meta+z');
  await wait(3000);
  console.log('after undo:\n' + diff());
  await page.keyboard.press('Meta+Shift+z');
  await wait(3500);
});
await experiment('undo button in toolbar', async () => {
  await pick('h1');
  await typeInto('font-size', '44');
  await page.locator('[data-action=preview-apply]').first().click();
  await wait(3000);
  const labels = await page.locator('button[aria-label]').evaluateAll((n) => n.map((e) => e.getAttribute('aria-label')));
  console.log('labels', JSON.stringify(labels.filter((l) => /undo|redo/i.test(l ?? ''))));
});
git('checkout', '--', '.');
await browser.close();
