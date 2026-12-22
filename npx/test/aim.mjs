import assert from 'node:assert/strict';

const COVER = '[data-feega-cover]';
const CARD = '[data-key]';
const CANVAS = '[data-testid=pages-canvas]';
const MAX_PANS = 4;
const PAN_SETTLE_MS = 400;
const GOAL_HEIGHT_SHARE = 0.35;

const onScreen = (box, frame) => ({
  x: frame.x + box.x * frame.scale,
  y: frame.y + box.y * frame.scale,
  width: box.width * frame.scale,
  height: box.height * frame.scale
});

const pointIn = (box, scale, position) => ({
  x: box.x + (position ? position.x / scale : box.width / 2),
  y: box.y + (position ? position.y / scale : box.height / 2)
});

const boxInPage = (target) =>
  target.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();

    return { x, y, width, height };
  });

const scrollToTarget = (target) =>
  target.evaluate((element) => {
    const { top, bottom } = element.getBoundingClientRect();
    if (bottom < 0 || top > innerHeight) {
      scrollBy({ top: top - innerHeight / 2, behavior: 'instant' });
    }
  });

const frameAtRest = (iframe) =>
  iframe.evaluate(async (element) => {
    const read = () => {
      const { x, y, width } = element.getBoundingClientRect();

      return { x, y, scale: width / element.offsetWidth };
    };
    const painted = () => new Promise((done) => requestAnimationFrame(done));

    for (let last = null; ; ) {
      const now = read();
      if (last && last.x === now.x && last.y === now.y && last.scale === now.scale) {
        return now;
      }
      last = now;
      await painted();
      await painted();
    }
  });

const coverOf = (iframe, point) =>
  iframe.evaluate(
    (element, { at, card }) => {
      const top = document.elementFromPoint(at.x, at.y);
      const own = element.closest(card) ?? element;

      return top && own.contains(top) ? null : (top?.outerHTML.slice(0, 160) ?? 'the edge of the window');
    },
    { at: point, card: CARD }
  );

const strangerAt = (target, point) =>
  target.evaluate(
    (element, { at, cover }) => {
      const top = document.elementsFromPoint(at.x, at.y).find((one) => !one.matches(cover)) ?? null;
      const icon = element.closest('svg');
      const meant = element.contains(top) || (icon !== null && icon === top?.closest('svg'));

      return meant ? null : (top?.outerHTML.slice(0, 160) ?? 'nothing');
    },
    { at: point, cover: COVER }
  );

async function pan(page, point) {
  const stage = await page.locator(CANVAS).boundingBox();
  const goal = { x: stage.x + stage.width / 2, y: stage.y + stage.height * GOAL_HEIGHT_SHARE };
  await page.mouse.move(goal.x, goal.y);
  await page.mouse.wheel(point.x - goal.x, point.y - goal.y);
  await page.waitForTimeout(PAN_SETTLE_MS);
}

async function aimAt(page, iframe, target, position) {
  let covering = null;
  await scrollToTarget(target);

  for (let pans = 0; pans <= MAX_PANS; pans += 1) {
    const frame = await frameAtRest(iframe);
    const inPage = pointIn(await boxInPage(target), frame.scale, position);
    const { x, y } = onScreen({ ...inPage, width: 0, height: 0 }, frame);
    covering = await coverOf(iframe, { x, y });
    if (covering === null) {
      const stranger = await strangerAt(target, inPage);
      assert.equal(stranger, null, `aimed at ${target} but found ${stranger} at ${inPage.x},${inPage.y} in the page`);

      return { x, y };
    }
    await pan(page, { x, y });
  }

  throw new Error(`aimed at ${target} but the editor keeps ${covering} over it`);
}

const screenBox = async (iframe, target) => onScreen(await boxInPage(target), await frameAtRest(iframe));

const POINTER_ACTIONS = {
  click: (page, { x, y }, options) => page.mouse.click(x, y, options),
  dblclick: (page, { x, y }, options) => page.mouse.dblclick(x, y, options),
  hover: (page, { x, y }) => page.mouse.move(x, y)
};

const isLocator = (value) => Boolean(value) && typeof value === 'object' && 'locator' in value;

function throughScale(page, iframe, target) {
  return new Proxy(target, {
    get(owner, key) {
      const act = POINTER_ACTIONS[key];
      if (act) {
        return async ({ position, ...options } = {}) => act(page, await aimAt(page, iframe, owner, position), options);
      }
      if (key === 'boundingBox') {
        return () => screenBox(iframe, owner);
      }

      const value = owner[key];
      if (typeof value !== 'function') {
        return value;
      }

      return (...args) => {
        const result = value.apply(owner, args);

        return isLocator(result) ? throughScale(page, iframe, result) : result;
      };
    }
  });
}

export const insideFrame = (page, iframe) => throughScale(page, iframe, iframe.contentFrame());
