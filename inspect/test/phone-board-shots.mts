import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { openPhone } from './phone-kit.mts';

const { panel, page, shot, tap, errors, root, screen } = await openPhone();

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
await page.waitForTimeout(900);
await shot('3-note-selected');
const share = async () => JSON.parse((await page.evaluate(`(() => { const items = [...document.querySelectorAll('[data-testid="board-item"]')]; const box = items.at(-1).getBoundingClientRect(); const card = document.querySelector('[data-testid="phone-board-item"]').getBoundingClientRect(); return JSON.stringify({ share: box.width / window.innerWidth, bottom: box.bottom, cardTop: card.top, bar: document.querySelectorAll('[data-testid="board-item-bar"], .arrange').length }); })()`)) as string) as { share: number; bottom: number; cardTop: number; bar: number };
const noted = await share();
assert.ok(noted.share >= 0.55, 'a new note is brought to about 60% of the width ' + JSON.stringify(noted));
assert.ok(noted.bottom <= noted.cardTop, 'the note sits above the card ' + JSON.stringify(noted));
assert.equal(noted.bar, 0, 'no group and arrange bar over an item on a phone');
assert.equal(await page.locator('[data-testid="phone-board-item"] form.ask [data-testid="phone-ask-send"]').count(), 1, 'the card asks Feego like the element sheet');

await tap(page.locator('[data-testid="board-item-close"]'));
await page.locator('[data-testid="phone-board-plus"]').waitFor();
await tap(page.locator('[data-testid="phone-board-plus"]'));
await tap(page.locator('[data-testid="board-add-link"]'));
await page.locator('[data-testid="board-add-link-input"]').fill('feega.app');
await tap(page.locator('[data-testid="board-add-link-go"]'));
await page.waitForTimeout(900);
await shot('3b-link-added');
assert.ok((await share()).share >= 0.55, 'a new link is brought to about 60% of the width');
await page.locator('[data-testid="phone-board-item"]').waitFor();
await tap(page.locator('[data-testid="board-item-close"]'));
await tap(page.locator('[data-testid="phone-board-plus"]'));
await tap(page.locator('[data-testid="board-add-page"]'));
await shot('4-add-page');
const names = await page.locator('[data-testid="board-add-page-row"]').allInnerTexts();
assert.ok(names.length > 0 && names.every((name) => !name.includes('/')), 'pages are listed by name: ' + names.join(','));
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


const WORLD = '[data-testid="board-canvas"] .world';
const rules = await page.evaluate(`(() => {
  const canvas = document.querySelector('[data-testid="board-canvas"]');
  const item = document.querySelector('[data-testid="board-item"]');
  const read = (el) => { const style = getComputedStyle(el); return [style.touchAction, style.webkitUserSelect || style.userSelect].join(); };
  const stop = (type, target) => { const made = new Event(type, { bubbles: true, cancelable: true }); target.dispatchEvent(made); return made.defaultPrevented; };
  return JSON.stringify({ canvas: read(canvas), item: read(item), touchmove: stop('touchmove', item), gesturestart: stop('gesturestart', item), gesturechange: stop('gesturechange', item), zoombar: document.querySelectorAll('[data-testid="canvas-zoom"]').length, strip: document.querySelectorAll('[data-testid="strip"]').length });
})()`);
const seen = JSON.parse(rules as string);
assert.equal(seen.canvas, 'none,none', 'canvas: touch-action none, no selection, no callout');
assert.equal(seen.item, 'none,none', 'item: touch-action none, no selection, no callout');
const css = readFileSync(new URL('../dist/webview/panel.css', import.meta.url), 'utf8');
assert.match(css, /@media \(pointer: coarse\)\{\.canvas\.svelte-[a-z0-9]+,\.canvas\.svelte-[a-z0-9]+ \*\{touch-action:none;-webkit-touch-callout:none/, 'the canvas and its children turn off the image callout');
assert.equal(seen.touchmove, true, 'touchmove is prevented');
assert.equal(seen.gesturestart, true, 'gesturestart is prevented');
assert.equal(seen.gesturechange, true, 'gesturechange is prevented');
assert.equal(seen.zoombar, 0, 'no zoom bar in the DOM on a phone');
assert.equal(seen.strip, 0, 'no old toolbar in the DOM on a phone');

const dragFromItem = `(() => {
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
  const item = document.querySelector('[data-testid="board-item"]');
  const box = item.getBoundingClientRect();
  const x = box.left + 10;
  const y = box.top + 10;
  const fire = (type, dx, dy) => item.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x + dx, clientY: y + dy, bubbles: true, cancelable: true, composed: true, isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
  fire('pointerdown', 0, 0);
  for (let step = 1; step <= 8; step++) fire('pointermove', step * 8, step * 4);
  fire('pointerup', 64, 32);
})()`;
const worldBefore = await page.locator(WORLD).getAttribute('style');
const itemBefore = await page.locator('[data-testid="board-item"]').first().getAttribute('style');
await page.evaluate(dragFromItem);
await page.waitForTimeout(600);
assert.notEqual(await page.locator(WORLD).getAttribute('style'), worldBefore, 'a finger moving on an item pans the board');
assert.equal(await page.locator('[data-testid="board-item"]').first().getAttribute('style'), itemBefore, 'the item stays where it is');
assert.equal(await page.locator('[data-testid="phone-board-item"]').count(), 0, 'a pan does not select');
await tap(page.locator('[data-testid="board-item"]').first());
await page.locator('[data-testid="phone-board-item"]').waitFor();
await shot('6b-tap-selects');
await tap(page.locator('[data-testid="board-item-close"]'));

const fitDir = join(root, '.feega', 'boards', 'fit');
mkdirSync(fitDir, { recursive: true });
const spread = [0, 1, 2, 3, 4, 5].map((at) => ({ id: `n-${at}`, kind: 'text', x: (at % 3) * 900, y: Math.floor(at / 3) * 500, w: 280, h: 60, author: null, source: `n-${at}.txt` }));
writeFileSync(join(fitDir, 'board.json'), JSON.stringify({ title: 'Spread out', items: spread }));
for (const one of spread) {
  writeFileSync(join(fitDir, one.source), `note ${one.id}`);
}
await page.evaluate("window.postMessage({kind: 'boards-changed'}, '*')");
await page.waitForTimeout(1200);
await tap(page.locator('[data-testid="phone-tab-boards"]'));
await page.locator('[data-testid="phone-project"]').waitFor();
await tap(page.locator('[data-testid="project-item"]', { hasText: 'Spread out' }));
await page.waitForTimeout(2500);
await shot('6c-fitted');
assert.equal((await page.locator('[data-testid="phone-name"]').innerText()).split('\n')[0], 'Spread out', 'the title is the name of the board');
const hull = JSON.parse((await page.evaluate(`(() => {
  const boxes = [...document.querySelectorAll('[data-testid="board-item"]')].map((el) => el.getBoundingClientRect());
  return JSON.stringify({ left: Math.min(...boxes.map((b) => b.left)), right: Math.max(...boxes.map((b) => b.right)), top: Math.min(...boxes.map((b) => b.top)), bottom: Math.max(...boxes.map((b) => b.bottom)) });
})()`)) as string);
assert.ok(hull.left >= 16 && hull.right <= screen.width - 16, 'the board opens with all its content inside, with a margin at the sides ' + JSON.stringify(hull));
assert.ok(hull.bottom <= screen.height - 100, 'the board opens clear of the bar below ' + JSON.stringify(hull));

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
