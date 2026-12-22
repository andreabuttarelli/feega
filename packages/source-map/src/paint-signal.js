import { contentBottom } from './content-bottom.js';
import { nextFrame } from './rest.js';

export const PAINTED = 'feega:painted';
export const PAGE_HEIGHT = 'feega:height';
export const HEIGHT_ASK = 'feega:height-ask';

const DARK_QUERY = '(prefers-color-scheme: dark)';

const IMAGE_POLL_MS = 50;
const FRAMES_AFTER_SETTLE = 2;

const imagesLoaded = (doc) => [...(doc.images ?? [])].every((image) => image.complete || image.loading === 'lazy');

const gone = (win) => typeof win.requestAnimationFrame !== 'function';

const afterFrames = (win, count, done) => {
  if (gone(win)) {
    return;
  }

  return count === 0 ? done() : nextFrame(win)(() => afterFrames(win, count - 1, done));
};

export function whenPainted(win, done, { pollMs = IMAGE_POLL_MS } = {}) {
  const doc = win.document;
  const check = () => (imagesLoaded(doc) ? afterFrames(win, FRAMES_AFTER_SETTLE, done) : setTimeout(check, pollMs));

  Promise.resolve(doc.fonts?.ready).then(check, check);
}

export const geometryOf = (win) => ({
  width: win.innerWidth,
  height: win.innerHeight,
  dpr: win.devicePixelRatio,
  scrollY: win.scrollY,
  scheme: win.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light'
});

const FLOOR_SLACK_PX = 1;

function pageHeight(win) {
  const scroll = win.document.documentElement.scrollHeight;
  const atFloor = scroll <= win.innerHeight + FLOOR_SLACK_PX;

  return (atFloor && contentBottom(win)) || scroll;
}

export function heightMeter(win) {
  let last = null;

  return () => {
    const viewport = win.innerHeight;
    const height = pageHeight(win);
    const followsViewport = last !== null && viewport > last.viewport && height - viewport === last.height - last.viewport;
    if (!followsViewport) {
      last = { viewport, height };
    }

    return last.height;
  };
}
