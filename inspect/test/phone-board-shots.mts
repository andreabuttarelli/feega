import assert from 'node:assert/strict';
import type { Page } from '@playwright/test';
import { openPhone } from './phone-kit.mts';

const { panel, page, shot, tap, errors } = await openPhone();

const scaleOf = async () => Number(await page.locator('[data-testid="board-canvas"]').getAttribute('data-scale'));

async function twoFingers(on: Page, from: [number, number, number, number], to: [number, number, number, number]) {
  await on.evaluate(`(() => {
    const from = ${JSON.stringify(from)};
    const to = ${JSON.stringify(to)};
    const root = document.querySelector('[data-testid="board-canvas"]');
    function fire(type, id, x, y) {
      root.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true, isPrimary: id === 1, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
    }
    fire('pointerdown', 1, from[0], from[1]);
    fire('pointerdown', 2, from[2], from[3]);
    for (let step = 1; step <= 6; step++) {
      const t = step / 6;
      fire('pointermove', 1, from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t);
      fire('pointermove', 2, from[2] + (to[2] - from[2]) * t, from[3] + (to[3] - from[3]) * t);
    }
    fire('pointerup', 1, to[0], to[1]);
    fire('pointerup', 2, to[2], to[3]);
  })()`);
}

await tap(page.locator('[data-testid="phone-tab-boards"]'));
await page.locator('[data-testid="phone-project"]').waitFor();
await tap(page.locator('[data-testid="project-new"]'));
await page.locator('[data-testid="board-canvas"]').waitFor();
await page.waitForTimeout(1500);
await shot('1-board-empty');

await tap(page.locator('[data-testid="phone-board-plus"]'));
await page.locator('[data-testid="phone-board-add"]').waitFor();
await shot('2-add-sheet');

await tap(page.locator('[data-testid="board-add-note"]'));
await page.locator('[data-testid="phone-board-item"]').waitFor();
await page.locator('[data-testid="board-item-text"]').fill('find your people');
await shot('3-note-selected');

await tap(page.locator('[data-testid="board-item-close"]'));
await page.locator('[data-testid="phone-board-plus"]').waitFor();
await tap(page.locator('[data-testid="phone-board-plus"]'));
await tap(page.locator('[data-testid="board-add-link"]'));
await page.locator('[data-testid="board-add-link-input"]').fill('feega.app');
await tap(page.locator('[data-testid="board-add-link-go"]'));
await shot('3b-link-added');
await page.locator('[data-testid="phone-board-item"]').waitFor();
await tap(page.locator('[data-testid="board-item-close"]'));
await tap(page.locator('[data-testid="phone-board-plus"]'));
await tap(page.locator('[data-testid="board-add-page"]'));
await shot('4-add-page');
await tap(page.locator('[data-testid="board-add-page-row"]').first());
await page.waitForTimeout(2500);
if (await page.locator('[data-testid="board-item-close"]').isVisible()) {
  await tap(page.locator('[data-testid="board-item-close"]'));
}
await page.waitForTimeout(800);
await shot('5-three-items');
if (process.env.PROBE) {
  const probe = "(() => { const el = document.elementFromPoint(195, 822); return el ? el.tagName + '.' + el.className + '#' + el.getAttribute('data-testid') + ' < ' + el.parentElement.className : 'null'; })()";
  console.log('probe', await page.evaluate(probe));
}

const before = await scaleOf();
await twoFingers(page, [140, 500, 250, 500], [60, 500, 330, 500]);
await page.waitForTimeout(300);
const after = await scaleOf();
assert.ok(after > before * 1.5, `pinch zooms in (${before} -> ${after})`);
await shot('6-pinched');

const moved = await page.locator('[data-testid="board-canvas"] .world').getAttribute('style');
await twoFingers(page, [140, 500, 250, 500], [140, 400, 250, 400]);
await page.waitForTimeout(300);
const panned = await page.locator('[data-testid="board-canvas"] .world').getAttribute('style');
assert.notEqual(panned, moved, 'two fingers moving together pan');
assert.equal(await scaleOf(), after, 'panning keeps the zoom');

assert.equal(await page.locator('[data-testid="phone-name"]').innerText().then((text) => text.length > 0), true);
const flow = {
  flow: {
    name: 'sign up',
    slug: 'sign-up',
    start: '/',
    viewport: { w: 390, h: 844 },
    steps: [
      { url: '/pricing', kind: 'click', label: 'Click Pricing', src: null, box: null, image: 'a.png' },
      { url: '/signup', kind: 'navigate', label: 'Go to /signup', src: null, box: null, image: 'b.png' },
      { url: '/signup', kind: 'submit', label: 'Submit the form', src: null, box: null, image: 'c.png' }
    ]
  },
  images: {}
};
const flowsMessage = { kind: 'flows', flows: [flow], layout: { v: 1, boxes: {}, devices: {}, hidden: [], copies: [], full: [] }, swarm: null, account: null };
await page.evaluate(`window.postMessage(${JSON.stringify(flowsMessage)}, '*')`);
await tap(page.locator('[data-testid="phone-tab-flows"]'));
await page.locator('[data-testid="phone-project"]').waitFor();
await shot('7-flows-list');
await tap(page.locator('[data-testid="project-item"]').first());
await page.locator('[data-testid="phone-flow"]').waitFor();
await shot('8-flow-path');
assert.equal(await page.locator('[data-testid="phone-flow-step"]').count(), 4, 'start and three steps');
assert.equal(await page.locator('[data-testid="phone-flow-name"]').innerText(), 'sign up');
for (const box of await page.locator('[data-testid="phone-flow-step"]').all()) {
  const size = await box.boundingBox();
  assert.ok(size && size.height >= 44, 'steps are 44px or taller');
}
await tap(page.locator('[data-testid="phone-flow-step"]').nth(1));
await page.waitForTimeout(1500);
assert.equal(await page.locator('[data-testid="phone-flow"]').count(), 0, 'a step opens its page');

assert.deepEqual(errors, [], 'no page errors');
await panel.close();
console.log('phone board ok');
process.exit(0);
