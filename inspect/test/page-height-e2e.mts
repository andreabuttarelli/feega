import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Frame, Page } from '@playwright/test';
import { openPanel } from './harness.mts';

process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

const SHOTS = process.env.SHOTS!;
const TAG = process.env.TAG ? `${process.env.TAG}-` : '';
const DOCKED = process.env.DOCKED === '1';
const FAKE_DPR = 2;
const APP = process.env.INSPECT_APP_ROOT!;
const SETTLE_MS = 2500;
const NOTICE_ONLY = process.env.NOTICE_ONLY === '1';
const READY_MS = 90_000;
const OFF_BY_PX = 1.5;
const SCROLL_PX = 120;
const DESKTOP = { width: 1440, classic: 810, device: 900 };
const PHONE_WIDTH = 390;
const PHONE_HEIGHT = 844;
const WINDOW = { width: 1440, height: 900 };
const failed: string[] = [];

mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(APP);
const { page } = panel;
await page.setViewportSize(WINDOW);

const check = (label: string, ok: boolean, seen?: unknown) => {
  console.log(ok ? 'PASS' : 'FAIL', label, seen === undefined ? '' : JSON.stringify(seen));
  ok || failed.push(label);
};
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${TAG}${name}.png`) });
const at = (id: string) => page.locator(`[data-testid="${id}"]`);

async function pageFrame(): Promise<Frame> {
  const until = Date.now() + READY_MS;
  while (Date.now() < until) {
    for (const frame of page.frames().slice(1)) {
      const holder = await frame.frameElement().catch(() => null);
      const ready = await holder?.evaluate((el) => el.closest('[data-testid=pages-canvas] [data-key]')?.querySelector('iframe') === el && (el as HTMLElement).dataset.ready === 'true').catch(() => false);
      if (ready && (await frame.locator('h1').count().catch(() => 0)) > 0) {
        return frame;
      }
    }
    await page.waitForTimeout(1000);
  }
  await shot('zz-never-ready');
  throw new Error('the canvas page never got ready');
}

const cardsOf = (p: Page) => p.evaluate(() => [...document.querySelectorAll('[data-testid=pages-canvas] [data-testid=canvas-frame]')].map((card) => {
  const holder = card.querySelector('iframe');

  return { key: card.getAttribute('data-key'), cardH: parseFloat((card as HTMLElement).style.height), iframeH: holder ? parseFloat(holder.style.height) : null };
}));

async function desktopCard() {
  const cards = await cardsOf(page);
  const card = cards.find((one) => one.key?.endsWith('desktop')) ?? cards[0];
  const frame = await pageFrame();
  const inner = await frame.evaluate(() => ({ h: innerHeight, w: innerWidth, vh: document.documentElement.getBoundingClientRect().height }));

  return { ...card, innerH: inner.h, innerW: inner.w };
}

const chatMenu = async () => (await at('pill-more').count()) > 0;

async function choose(id: string) {
  if (await chatMenu()) {
    (await at('pill-menu').count()) === 0 && (await at('pill-more').click());
    (await at('menu-row-page-height').count()) > 0 && (await at('menu-row-page-height').click());
    await at(`menu-choice-${id}`).click();
  } else {
    await at('more-toggle').click();
    await at(`page-height-${id}`).click();
  }
  await page.waitForTimeout(SETTLE_MS);
}

const spread = (a: number[], b: number[]) => Math.max(...[0, 1, 2].map((i) => Math.abs(a[i] - b[i])));

async function outlined(selector: string) {
  const frame = await pageFrame();
  const box = await frame.locator(selector).first().evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();

    return [x, y, width, height];
  });
  const holder = await (await frame.frameElement()).evaluate((el) => {
    const { x, y, width } = el.getBoundingClientRect();

    return { x, y, zoom: width / (el as HTMLElement).offsetWidth };
  });
  const inPage = (await page.locator('[data-testid="pick-outline"][data-in-page]').count()) > 0;
  const marks = inPage
    ? await frame.evaluate(() => [...document.querySelectorAll('[data-feega-mark]')].filter((one) => getComputedStyle(one).display !== 'none').map((one) => one.getBoundingClientRect()).map((m) => [m.x, m.y, m.width, m.height]))
    : (await at('pick-outline').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((m) => [m.x, m.y, m.width, m.height]))).map(([x, y, w, h]) => [(x - holder.x) / holder.zoom, (y - holder.y) / holder.zoom, w / holder.zoom, h / holder.zoom]);

  return { on: marks.some((mark) => spread(mark, box) <= OFF_BY_PX), inPage, box: box.map(Math.round), marks: marks.map((mark) => mark.map(Math.round)) };
}

let pointerAt = { x: 0, y: 0 };

async function clickH1() {
  const frame = await pageFrame();
  const spot = await frame.locator('h1').first().evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const { x, y, width, height } = range.getBoundingClientRect();

    return { x: x + Math.min(width / 2, 60), y: y + height / 2 };
  });
  const holder = await (await frame.frameElement()).evaluate((el) => {
    const { x, y, width } = el.getBoundingClientRect();

    return { x, y, zoom: width / (el as HTMLElement).offsetWidth };
  });
  const x = holder.x + spot.x * holder.zoom;
  const y = holder.y + spot.y * holder.zoom;
  pointerAt = { x, y };
  await page.mouse.move(x, y, { steps: 4 });
  await page.mouse.click(x, y);
  await page.waitForTimeout(1800);
}

await pageFrame();
await page.waitForTimeout(4000);
if (DOCKED) {
  await at('chat-float-out').click();
  await page.waitForTimeout(SETTLE_MS);
}
if ((await at('pill-edit').count()) > 0) {
  await at('pill-edit').click();
  await page.waitForTimeout(1500);
}

if (NOTICE_ONLY) {
  await page.addInitScript((dpr) => Object.defineProperty(window, 'devicePixelRatio', { get: () => dpr }), FAKE_DPR);
  await page.reload();
  await pageFrame();
  await page.waitForTimeout(SETTLE_MS * 2);
  if (DOCKED) {
    await at('chat-float-out').click();
    await page.waitForTimeout(SETTLE_MS);
  }
  const chat = await chatMenu();
  const noticeId = chat ? 'notice-line' : 'page-height-notice';
  const fixId = chat ? 'notice-action' : 'page-height-fix';
  const shown = await at(noticeId).count();
  await shot('7-notice');
  check('the notice shows for tall pages in Full page', shown === 1);
  const notice = await at(noticeId).boundingBox();
  const others = await Promise.all(['ai-input', 'action-pill', 'strip', 'more-toggle'].map(async (id) => [id, (await at(id).count()) > 0 ? await at(id).first().boundingBox() : null] as const));
  const overlaps = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  console.log('notice-box', JSON.stringify(notice), JSON.stringify(others));
  check('the notice covers neither the chat box nor the canvas bar', notice !== null && others.every(([, box]) => box === null || !overlaps(notice, box)), others);
  await at(fixId).click();
  await page.waitForTimeout(SETTLE_MS);
  check('Use fixed size switches to Device screen and closes the notice', (await at(noticeId).count()) === 0);
  const fixed = await cardsOf(page);
  check('every card got a fixed height', fixed.every((one) => one.iframeH === one.cardH && one.cardH! <= 1400), fixed);
  await page.reload();
  await pageFrame();
  await page.waitForTimeout(SETTLE_MS * 2);
  check('the notice does not come back after a reload', (await at(noticeId).count()) === 0);
  await panel.close();
  assert.equal(failed.length, 0, failed.join('\n'));
  process.exit(0);
}

const full = await desktopCard();
console.log('full', JSON.stringify(full));
check('Full page keeps the page taller than the screen', full.cardH > DESKTOP.classic && full.iframeH === full.cardH, full);
await shot('1-full');

if (await chatMenu()) {
  await at('pill-more').click();
  await page.waitForTimeout(500);
  await at('menu-row-page-height').click();
  await page.waitForTimeout(500);
  await shot('2-menu');
  const row = await at('menu-choice-device').evaluate((el) => ({ text: el.textContent, tagInside: el.querySelector('[data-testid=menu-tag-device]') !== null }));
  check('Device screen is marked recommended on its own row', row.tagInside && row.text?.includes('recommended') === true, row);
  const menu = await at('pill-menu').innerText();
  check('the menu lists the three choices', ['Full page', 'Classic', 'Device screen'].every((label) => menu.includes(label)), menu);
} else {
  await at('more-toggle').click();
  await page.waitForTimeout(500);
  await shot('2-menu');
  const menu = await at('page-height').innerText();
  check('the menu lists the three choices', ['Full page', 'Classic', 'Device screen'].every((label) => menu.includes(label)), menu);
  check('Device screen is marked recommended', menu.includes('recommended'), menu);
}
await page.keyboard.press('Escape');

await choose('classic');
const classic = await desktopCard();
console.log('classic', JSON.stringify(classic));
check('Classic: the iframe is 16:9 of its width', classic.iframeH === DESKTOP.classic && classic.cardH === DESKTOP.classic, classic);
check('Classic: the page sees that height as its viewport', classic.innerH === DESKTOP.classic && classic.innerW === DESKTOP.width, classic);
const label = (await page.locator('[data-testid=device-name] em').first().innerText()).replace(/\s/g, '');
check('the card label says the real size', label === `${DESKTOP.width}×${DESKTOP.classic}`, label);
await shot('3-classic');

await choose('device');
const device = await desktopCard();
console.log('device', JSON.stringify(device));
check('Device screen: the iframe is the screen height', device.iframeH === DESKTOP.device && device.innerH === DESKTOP.device, device);
await shot('3-device');

await choose('full');
const back = await desktopCard();
check('Full page: back to the whole page', back.iframeH! > DESKTOP.device * 2, back);
await shot('3-full');

await choose('classic');
await clickH1();
const picked = await outlined('h1');
check('the outline is on the heading', picked.on, picked);
await shot('4-selected');

const frame = await pageFrame();
const room = await frame.locator('h1').first().evaluate((el) => el.getBoundingClientRect().top);
const by = Math.max(1, Math.min(SCROLL_PX, Math.floor(room) - 10));
await page.mouse.move(pointerAt.x, pointerAt.y);
await page.mouse.wheel(0, by);
await page.waitForTimeout(2500);
const scrolled = await frame.evaluate(() => scrollY);
const after = await outlined('h1');
check('the page scrolled inside its card', scrolled > 0, { scrolled });
check('the outline follows the heading after the inner scroll', after.on, after);
const hoverBoxes = () => page.locator('[data-testid=hover-outline]').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }));
const beforeNudge = await hoverBoxes();
await page.mouse.move(pointerAt.x + 1, pointerAt.y + 1);
await page.waitForTimeout(1000);
const afterNudge = await hoverBoxes();
check('no hover outline is left at the old position after the inner scroll', beforeNudge.length === 0 || JSON.stringify(beforeNudge) === JSON.stringify(afterNudge), { beforeNudge, afterNudge });
await shot('5-inner-scroll');

await page.mouse.move(WINDOW.width / 2, WINDOW.height / 2);
await page.keyboard.down('Control');
await page.mouse.wheel(0, -200);
await page.keyboard.up('Control');
await page.waitForTimeout(2000);
const zoomed = await outlined('h1');
check('the outline stays on the heading after a zoom', zoomed.on, zoomed);
await shot('6-zoomed');

await choose('device');
await page.reload();
await pageFrame();
await page.waitForTimeout(4000);
const kept = await desktopCard();
console.log('after reload', JSON.stringify(kept));
check('the choice is remembered after a reload', kept.iframeH === DESKTOP.device, kept);

await page.setViewportSize({ width: PHONE_WIDTH, height: PHONE_HEIGHT });
await page.waitForTimeout(SETTLE_MS * 2);
await shot('8-390');
await panel.close();
assert.equal(failed.length, 0, failed.join('\n'));
process.exit(0);
