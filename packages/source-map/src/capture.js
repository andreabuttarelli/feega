import { MARK_ATTR, SOURCE_ATTR } from './runtime.js';
import { geometryOf } from './paint-signal.js';
import { withSharpPosts } from './post-shader.js';

export const CAPTURE = 'feega:capture';
export const CAPTURED = 'feega:captured';

const PNG_PREFIX = 'data:image/png;base64,';
const PAPER = '#ffffff';
const LINK_TAGS = new Set(['A', 'BUTTON', 'FORM', 'AREA']);
const SOURCE_FILE = /^(.*):\d+:\d+$/;
const TRANSPARENT = new Set(['', 'transparent', 'rgba(0, 0, 0, 0)']);
const NATURAL_SCALE = 1;
const MAX_SHARP_SCALE = 4;

export const loadRenderer = async () => (await import('./capture-lib.js')).domToPng;

const backdropOf = (win) => {
  const doc = win.document;
  const painted = [doc.body, doc.documentElement].map((node) => win.getComputedStyle(node).backgroundColor).find((colour) => !TRANSPARENT.has(colour));
  return painted ?? PAPER;
};

const NOT_CLONEABLE = new Set(['VITE-ERROR-OVERLAY']);
const cloneable = (node) => !NOT_CLONEABLE.has(node.nodeName) && node.hasAttribute?.(MARK_ATTR) !== true;

const tabOptions = (win, request) => ({
  filter: cloneable,
  width: win.innerWidth,
  height: win.innerHeight,
  ...(request.scale ? { scale: request.scale } : {}),
  backgroundColor: backdropOf(win),
  features: { restoreScrollPosition: !win.scrollX && !win.scrollY },
  style: { transform: `translate(${-win.scrollX}px, ${-win.scrollY}px)`, transformOrigin: 'top left' }
});

const selected = (doc, { selector, index }) => {
  if (typeof selector !== 'string') {
    return null;
  }
  const found = doc.querySelectorAll(selector);
  return found[index ?? 0] ?? found[0] ?? null;
};

const sharpScale = (element, fit) => {
  const box = element.getBoundingClientRect();
  if (!box.width || !box.height) {
    return NATURAL_SCALE;
  }

  return Math.min(MAX_SHARP_SCALE, Math.max(NATURAL_SCALE, Math.ceil(Math.min(fit.width / box.width, fit.height / box.height))));
};

const rebuildLayout = (win) => {
  const root = win.document.documentElement;
  const { scrollX, scrollY } = win;
  const shown = root.style.display;
  root.style.display = 'none';
  void root.offsetWidth;
  root.style.display = shown;
  win.scrollTo?.(scrollX, scrollY);
};

export const MEDIA_WAIT_MS = 2000;

const LAZY_MEDIA = [
  { selector: 'video[preload="none"]', name: 'preload', lazy: 'none', now: 'auto' },
  { selector: 'img[loading="lazy"]', name: 'loading', lazy: 'lazy', now: 'eager' }
];

async function withLoadedMedia(doc, draw) {
  const waiting = LAZY_MEDIA.flatMap((kind) => [...doc.querySelectorAll(kind.selector)].map((media) => ({ media, ...kind })));
  waiting.forEach(({ media, name, now }) => media.setAttribute(name, now));
  try {
    return await draw();
  } finally {
    waiting.forEach(({ media, name, lazy }) => media.setAttribute(name, lazy));
  }
}

export async function captureTab(win, request, render) {
  const doc = win.document;
  await doc.fonts?.ready;
  rebuildLayout(win);
  const element = selected(doc, request);
  if (element && win.getComputedStyle(element).display === 'none') {
    throw new Error('the element is hidden');
  }
  if (element && element.getElementsByTagName('*').length > (request.limit ?? Infinity)) {
    throw new Error('the element is too large');
  }
  const options = element ? { filter: cloneable, style: { margin: '0' }, ...(request.fit ? { scale: sharpScale(element, request.fit) } : {}) } : tabOptions(win, request);
  const url = await withSharpPosts(doc, options.scale ?? NATURAL_SCALE, () => withLoadedMedia(doc, () => render(element ?? doc.documentElement, { timeout: MEDIA_WAIT_MS, ...options })));
  return url.startsWith(PNG_PREFIX) ? url.slice(PNG_PREFIX.length) : url;
}

const fileOf = (src) => src.match(SOURCE_FILE)?.[1];

const TRAILING_SLASH = /\/$/;
const LOCALE_PREFIX = /^\/[a-z]{2}(-[A-Za-z]{2})?(?=\/|$)/;
const HOME = '/';

const hrefPathOf = (win, el) => {
  const raw = el.tagName === 'A' ? el.getAttribute('href') : null;
  if (raw === null) {
    return null;
  }
  try {
    const url = new URL(raw, win.location.href);

    return url.origin === win.location.origin ? url.pathname.replace(TRAILING_SLASH, '') || HOME : null;
  } catch {
    return null;
  }
};

const LABEL_MAX = 40;
const WHITESPACE = /\s+/g;

const textOf = (el) => (el.textContent ?? '').replace(WHITESPACE, ' ').trim().slice(0, LABEL_MAX);

const withoutLocale = (path) => path.replace(LOCALE_PREFIX, '') || HOME;

const goesTo = (path, wanted) => path !== null && (wanted.has(path) || wanted.has(withoutLocale(path)));

const isWanted = (wanted, file) => file !== undefined && (wanted.has(file) || [...wanted].some((one) => file.endsWith(`/${one}`)));

const WAY_SELECTOR = 'a[href], button, summary, form, input[type="submit"], [role="button"], [role="link"]';

const pinned = (win, el) => {
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
    const position = win.getComputedStyle(node).position;
    if (position === 'fixed' || position === 'sticky') {
      return true;
    }
  }

  return false;
};

const seen = (win, el, box) => {
  const style = win.getComputedStyle(el);

  return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0;
};

const samePageAnchor = (win, el) => {
  const raw = el.tagName === 'A' ? el.getAttribute('href') : null;
  if (raw === null) {
    return false;
  }
  try {
    const url = new URL(raw, win.location.href);

    return url.hash !== '' && url.origin === win.location.origin && url.pathname === win.location.pathname;
  } catch {
    return false;
  }
};

export function waysOut(win) {
  return [...win.document.querySelectorAll(WAY_SELECTOR)].flatMap((el) => {
    const box = el.getBoundingClientRect();
    if (!seen(win, el, box)) {
      return [];
    }
    const href = hrefPathOf(win, el);
    const external = el.tagName === 'A' && href === null && /^https?:/i.test(el.getAttribute('href') ?? '');
    const place = { src: el.getAttribute(SOURCE_ATTR) ?? '', tag: el.tagName.toLowerCase(), x: box.left + win.scrollX, y: box.top + win.scrollY, w: box.width, h: box.height };
    const text = textOf(el);
    const hash = samePageAnchor(win, el);

    return [{ ...place, ...(hash ? { hash: true } : {}), ...(href === null ? {} : { href }), ...(external ? { outside: el.getAttribute('href') } : {}), ...(text === '' ? {} : { text }), ...(pinned(win, el) ? { fixed: true } : {}) }];
  });
}

export function linkAnchors(win, files, paths) {
  const wantedFiles = new Set(files ?? []);
  const wantedPaths = new Set(paths ?? []);
  const found = [...win.document.querySelectorAll(`[${SOURCE_ATTR}]`)]
    .map((el) => ({ el, href: hrefPathOf(win, el) }))
    .filter(({ el, href }) => LINK_TAGS.has(el.tagName) && (isWanted(wantedFiles, fileOf(el.getAttribute(SOURCE_ATTR))) || goesTo(href, wantedPaths)));

  return found.map(({ el, href }) => {
    const box = el.getBoundingClientRect();
    const place = { src: el.getAttribute(SOURCE_ATTR), tag: el.tagName.toLowerCase(), x: box.left + win.scrollX, y: box.top + win.scrollY, w: box.width, h: box.height };

    const named = href === null ? place : { ...place, href };
    const text = textOf(el);

    return text === '' ? named : { ...named, text };
  });
}

const ANIMATION_WAIT_MS = 1500;
const FRAMES_AFTER_SETTLE = 2;

const nextFrame = (win) => new Promise((resolve) => win.requestAnimationFrame(resolve));

async function settled(win) {
  const running = (win.document.getAnimations?.() ?? []).map((animation) => animation.finished.catch(() => undefined));
  await Promise.race([Promise.all(running), new Promise((resolve) => setTimeout(resolve, ANIMATION_WAIT_MS))]);
  for (let frame = 0; frame < FRAMES_AFTER_SETTLE; frame++) {
    await nextFrame(win);
  }
}

const SERVER_ERROR = 500;
const FILES_QUIET_MS = 700;
const FILES_WAIT_MS = 8000;
const FILES_POLL_MS = 100;
const FILES_REMEMBERED = 10_000;

export const rememberFiles = (win) => win.performance.setResourceTimingBufferSize?.(FILES_REMEMBERED);

const statusOf = (win) => win.performance.getEntriesByType?.('navigation')[0]?.responseStatus ?? 0;

const lastFileAt = (win) => (win.performance.getEntriesByType?.('resource') ?? []).reduce((last, file) => Math.max(last, file.responseEnd), 0);

async function filesLoaded(win) {
  const giveUpAt = win.performance.now() + FILES_WAIT_MS;
  while (win.performance.now() < giveUpAt && lastFileAt(win) > 0 && win.performance.now() - lastFileAt(win) < FILES_QUIET_MS) {
    await new Promise((resolve) => setTimeout(resolve, FILES_POLL_MS));
  }
}

export async function captureFull(win, request, render) {
  const doc = win.document;
  if (!request.state && statusOf(win) >= SERVER_ERROR) {
    throw new Error(`the page answered ${statusOf(win)}`);
  }
  await filesLoaded(win);
  await doc.fonts?.ready;
  rebuildLayout(win);
  await settled(win);
  const anchors = request.all ? waysOut(win) : linkAnchors(win, request.sources, request.paths);
  const document = doc.documentElement.scrollHeight;
  const height = Math.min(document, request.maxHeight);
  const options = { filter: cloneable, width: win.innerWidth, height, scale: request.scale, backgroundColor: backdropOf(win), style: { width: `${doc.documentElement.clientWidth}px` } };
  const url = request.bare ? '' : await withSharpPosts(doc, request.scale ?? NATURAL_SCALE, () => withLoadedMedia(doc, () => render(doc.documentElement, { timeout: MEDIA_WAIT_MS, ...options })));

  return { png: url.startsWith(PNG_PREFIX) ? url.slice(PNG_PREFIX.length) : url, height, capped: document > height, anchors, hits: win.__feegaData?.hits ?? 0, geometry: geometryOf(win) };
}
