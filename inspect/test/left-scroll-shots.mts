import assert from 'node:assert/strict';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS!;
const panel = await openPanel(process.env.INSPECT_APP_ROOT!, undefined, undefined, undefined, { opensOnFlows: true });
const { page } = panel;
await page.waitForTimeout(3000);

await page.evaluate(`['pages-section', 'layers-section'].forEach((id) => {
  for (let i = 0; i < 80; i++) {
    const row = document.createElement('div');
    row.textContent = 'row ' + i;
    row.style.cssText = 'height:24px;padding:0 16px;color:#ccc';
    document.querySelector('[data-testid=' + id + ']').appendChild(row);
  }
})`);
await page.waitForTimeout(300);

const probe = () =>
  page.evaluate(`(() => {
    const el = (sel) => document.querySelector(sel);
    const left = el('aside.left');
    return { left: left.scrollTop, leftOverflow: left.scrollHeight - left.clientHeight, head: el('.left-head').getBoundingClientRect().top, pages: el('[data-testid=pages-section]').scrollTop, layers: el('[data-testid=layers-section]').scrollTop };
  })()`) as Promise<{ left: number; leftOverflow: number; head: number; pages: number; layers: number }>;
const before = await probe();
await page.locator('[data-testid=pages-section]').evaluate((e) => (e.scrollTop = 400));
await page.locator('[data-testid=layers-section]').evaluate((e) => (e.scrollTop = 600));
await page.mouse.move(300, 300);
await page.mouse.wheel(0, 500);
await page.waitForTimeout(300);
const after = await probe();
console.log(JSON.stringify({ before, after }));
assert.equal(after.left, 0);
assert.equal(after.leftOverflow, 0);
assert.equal(after.head, before.head);
assert.ok(after.pages > 0 && after.layers > 0);
await page.screenshot({ path: join(SHOTS, `${process.env.TAG}-left-scroll.png`), clip: { x: 0, y: 0, width: 700, height: 900 } });
await page.locator('[data-testid=components-tab]').click();
await page.waitForTimeout(500);
await page.screenshot({ path: join(SHOTS, `${process.env.TAG}-left-components.png`), clip: { x: 0, y: 0, width: 700, height: 900 } });
await panel.close();
process.exit(0);
