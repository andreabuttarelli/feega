import assert from 'node:assert/strict';
import { openPhone } from './phone-kit.mts';

const { panel, page, shot, tap, errors, screen } = await openPhone();

const AUDIT = `(() => {
  const width = window.innerWidth;
  const bad = [];
  const inside = (el, selector) => el.closest(selector) !== null;
  const name = (el) => el.tagName.toLowerCase() + (el.dataset.testid ? '[' + el.dataset.testid + ']' : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').filter(Boolean).slice(0, 2).join('.') : '');
  if (document.documentElement.scrollWidth > width) bad.push('document ' + document.documentElement.scrollWidth);
  for (const el of document.querySelectorAll('body *')) {
    if (inside(el, '[data-testid="board-canvas"], [data-testid="canvas-stage"], .canvas, iframe, svg, [data-sideways]')) continue;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    const box = el.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) continue;
    if (/(auto|scroll)/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1) bad.push('scrolls sideways ' + name(el) + ' ' + el.scrollWidth + '>' + el.clientWidth);
    else if (box.right > width + 1 && style.position !== 'fixed') bad.push('past the edge ' + name(el) + ' right=' + Math.round(box.right));
  }
  return JSON.stringify(bad.slice(0, 8));
})()`;

const failures: string[] = [];

async function audit(place: string) {
  await page.waitForTimeout(700);
  const found = JSON.parse((await page.evaluate(AUDIT)) as string) as string[];
  await shot(`overflow-${place.replace(/[^a-z0-9]+/gi, '-')}`);
  found.length > 0 && failures.push(`${place}: ${found.join(' | ')}`);
}

async function closeSheets() {
  await page.keyboard.press('Escape');
  while ((await page.locator('[data-testid="sheet-close"]').count()) > 0) {
    await tap(page.locator('[data-testid="sheet-close"]').last());
    await page.waitForTimeout(400);
  }
}

await audit('home');

for (const tab of ['pages', 'boards', 'flows']) {
  await tap(page.locator(`[data-testid="phone-tab-${tab}"]`));
  await page.locator('[data-testid="phone-project"]').waitFor();
  await audit(`your project, ${tab}`);
  await closeSheets();
}

await tap(page.locator('[data-testid="phone-tab-more"]'));
await page.locator('[data-testid="phone-sheet"]').waitFor();
await audit('more');
await page.locator('[data-testid="phone-sheet"] .body').first().evaluate((el) => el.scrollTo(0, 2000));
await audit('more, scrolled');
await tap(page.locator('[data-testid="more-publish"] button').first());
await audit('publish');
await page.keyboard.press('Escape');
await tap(page.locator('[data-testid="more-account"] button').first());
await audit('settings and account');
await closeSheets();

const PLACES = ['design-system', 'data', 'changes', 'cms'];
for (const place of PLACES) {
  if ((await page.locator('[data-testid="phone-sheet"]').count()) === 0) {
    await tap(page.locator('[data-testid="phone-tab-more"]'));
    await page.locator('[data-testid="phone-sheet"]').waitFor();
  }
  if ((await page.locator(`[data-testid="more-place-${place}"]`).count()) === 0) {
    continue;
  }
  await tap(page.locator(`[data-testid="more-place-${place}"]`));
  await page.waitForTimeout(1200);
  await audit(place);
  await tap(page.locator('[data-testid="phone-tab-more"]'));
  await page.locator('[data-testid="phone-sheet"]').waitFor();
}
await closeSheets();

await tap(page.locator('[data-testid="phone-tab-pages"]'));
await tap(page.locator('[data-testid="project-item"]').first());
await page.waitForTimeout(1200);
await page.evaluate(`window.postMessage({ kind: 'ai-chats', chats: [] }, '*')`);
await page.evaluate(`window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Feego', role: 'Asks', provider: 'opencode', instructions: 'Help.' }] }, '*')`);
await page.waitForTimeout(500);
await tap(page.locator('[data-testid="phone-feego"]'));
await page.locator('[data-testid="phone-feego-sheet"]').waitFor();
await page.waitForTimeout(500);
await audit('feego');

assert.deepEqual(failures, [], `pages wider than ${screen.width}px:\n${failures.join('\n')}`);
assert.deepEqual(errors, [], 'no page errors');
await panel.close();
console.log('phone overflow ok');
