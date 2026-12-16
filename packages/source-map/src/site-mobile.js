import { SOURCE_ATTR } from './runtime.js';

const SCAN_CAP = 4000;
const TEXT_CAP = 40;
const CLIPPING = new Set(['hidden', 'clip', 'auto', 'scroll']);
const SIDEWAYS_CLIP = new Set(['hidden', 'clip']);
const PINNED = new Set(['fixed']);
const VISUALLY_HIDDEN_PX = 1;
const NO_CLIP = new Set(['', 'none', 'auto']);

const sourceOf = (element) => element.closest(`[${SOURCE_ATTR}]`)?.getAttribute(SOURCE_ATTR) ?? null;

const scanned = (doc) => [...doc.body.querySelectorAll('*')].slice(0, SCAN_CAP);

function clippedByAncestor(win, element) {
  for (let up = element.parentElement; up && up !== win.document.body && up !== win.document.documentElement; up = up.parentElement) {
    if (CLIPPING.has(win.getComputedStyle(up).overflowX)) {
      return true;
    }
  }

  return false;
}

function spillOf(rect, width, tolerance) {
  const entersFromRight = rect.left < width && rect.right > width + tolerance;
  const entersFromLeft = rect.right > 0 && rect.left < -tolerance;

  return Math.max(entersFromRight ? rect.right - width : 0, entersFromLeft ? -rect.left : 0);
}

function hidden(win, element, rect) {
  const style = win.getComputedStyle(element);

  return rect.width === 0 || rect.height === 0 || style.display === 'none' || style.visibility === 'hidden' || PINNED.has(style.position);
}

export function overflowOf(win, { tolerance, maxElements }) {
  const doc = win.document;
  const width = win.innerWidth;
  const rootClips = [doc.documentElement, doc.body].some((root) => SIDEWAYS_CLIP.has(win.getComputedStyle(root).overflowX));
  const scrollWidth = doc.documentElement.scrollWidth;
  const page = !rootClips && scrollWidth > width + tolerance ? { scrollWidth, width } : null;

  const spilling = scanned(doc).flatMap((element) => {
    const rect = element.getBoundingClientRect();
    const overflow = spillOf(rect, width, tolerance);
    const out = overflow > 0 && !hidden(win, element, rect) && !clippedByAncestor(win, element);

    return out ? [{ element, overflow }] : [];
  });

  const outermost = spilling.filter(({ element }) => !spilling.some((other) => other.element !== element && other.element.contains(element)));
  const elements = outermost
    .sort((a, b) => b.overflow - a.overflow)
    .slice(0, maxElements)
    .map(({ element, overflow }) => ({ src: sourceOf(element), tag: element.tagName.toLowerCase(), overflow }));

  return { page, elements };
}

const pixels = (value) => Number.parseFloat(value);

function isVisuallyHidden(win, element) {
  const style = win.getComputedStyle(element);
  const tiny = pixels(style.width) <= VISUALLY_HIDDEN_PX && pixels(style.height) <= VISUALLY_HIDDEN_PX;
  const cut = SIDEWAYS_CLIP.has(style.overflowX) || SIDEWAYS_CLIP.has(style.overflow) || !NO_CLIP.has(style.clipPath) || !NO_CLIP.has(style.clip);

  return tiny && cut;
}

function offScreen(win, element) {
  for (let node = element; node; node = node.parentElement) {
    if (node.getAttribute('aria-hidden') === 'true' || isVisuallyHidden(win, node)) {
      return true;
    }
  }

  return false;
}

const ownText = (element) =>
  [...element.childNodes]
    .filter((node) => node.nodeType === 3)
    .map((node) => node.textContent)
    .join('')
    .trim();

export function clippedOf(win, { tolerance, maxElements }) {
  return scanned(win.document)
    .flatMap((element) => {
      const text = ownText(element);
      const style = win.getComputedStyle(element);
      const overflow = element.scrollWidth - element.clientWidth;
      const cut = text !== '' && SIDEWAYS_CLIP.has(style.overflowX) && style.textOverflow !== 'ellipsis' && style.display !== 'none' && overflow > tolerance && !offScreen(win, element);

      return cut ? [{ src: sourceOf(element), tag: element.tagName.toLowerCase(), text: text.slice(0, TEXT_CAP), overflow }] : [];
    })
    .sort((a, b) => b.overflow - a.overflow)
    .slice(0, maxElements);
}
