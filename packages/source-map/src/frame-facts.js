export const REFERENCE_WIDTH_PX = 1080;
export const MIN_TEXT_PX = 24;
export const MIN_CONTRAST = 4.5;
export const MIN_CONTRAST_LARGE = 3;
export const LARGE_TEXT_PX = 24;
export const LARGE_BOLD_TEXT_PX = 18.66;
const BOLD_WEIGHT = 700;
const TEXT_NODE = 3;
const SNIPPET_CHARS = 60;
const MAX_FACTS = 24;
const EDGE_SLACK_PX = 1;
const OPAQUE = 0.98;
const CHANNEL_MAX = 255;
const WHITE = [255, 255, 255];
const COLOR = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)$/;
const CLIPS = new Set(['hidden', 'clip', 'scroll', 'auto']);

const roundTo = (value, places) => Math.round(value * 10 ** places) / 10 ** places;

function parseColor(text) {
  const found = COLOR.exec(String(text).trim());
  if (!found) {
    return null;
  }
  const alpha = found[4] === undefined ? 1 : found[4].endsWith('%') ? Number(found[4].slice(0, -1)) / 100 : Number(found[4]);

  return { rgb: [Number(found[1]), Number(found[2]), Number(found[3])], alpha };
}

const luminance = ([r, g, b]) => {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const unit = channel / CHANNEL_MAX;

    return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
};

export function contrastOf(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);

  return (light + 0.05) / (dark + 0.05);
}

const blend = (top, alpha, under) => top.map((channel, at) => Math.round(channel * alpha + under[at] * (1 - alpha)));

const ownText = (el) => [...el.childNodes].filter((node) => node.nodeType === TEXT_NODE).map((node) => node.textContent).join(' ').replace(/\s+/g, ' ').trim();

const rgbText = (rgb) => `rgb(${rgb.join(', ')})`;

function backgroundOf(win, el, stop) {
  const layers = [];
  for (let node = el; node; node = node.parentElement) {
    const style = win.getComputedStyle(node);
    if (style.backgroundImage && style.backgroundImage !== 'none') {
      return null;
    }
    const color = parseColor(style.backgroundColor);
    if (color && color.alpha > 0) {
      layers.push(color);
      if (color.alpha >= OPAQUE) {
        break;
      }
    }
    if (node === stop) {
      break;
    }
  }

  return layers.reduceRight((under, layer) => blend(layer.rgb, layer.alpha, under), WHITE);
}

function sidesOutside(box, frame, size) {
  const sides = [];
  box.left < frame.left - EDGE_SLACK_PX && sides.push('left');
  box.right > frame.left + size.width + EDGE_SLACK_PX && sides.push('right');
  box.top < frame.top - EDGE_SLACK_PX && sides.push('top');
  box.bottom > frame.top + size.height + EDGE_SLACK_PX && sides.push('bottom');

  return sides;
}

function isCutByParent(win, el, box, stop) {
  for (let node = el.parentElement; node && node !== stop.parentElement; node = node.parentElement) {
    const style = win.getComputedStyle(node);
    if (![style.overflow, style.overflowX, style.overflowY].some((value) => CLIPS.has(value))) {
      continue;
    }
    const outer = node.getBoundingClientRect();
    if (box.right > outer.right + EDGE_SLACK_PX || box.bottom > outer.bottom + EDGE_SLACK_PX || box.left < outer.left - EDGE_SLACK_PX || box.top < outer.top - EDGE_SLACK_PX) {
      return true;
    }
  }

  return false;
}

const isHidden = (style) => style.display === 'none' || style.visibility === 'hidden' || (style.opacity !== '' && Number(style.opacity) === 0);

export function measureFrame(win, size) {
  const root = win.document.getElementById('root');
  const frame = root?.firstElementChild;
  if (!frame) {
    return [];
  }
  const minPx = roundTo((MIN_TEXT_PX * size.width) / REFERENCE_WIDTH_PX, 1);
  const origin = frame.getBoundingClientRect();
  const facts = [];

  for (const el of [frame, ...frame.querySelectorAll('*')]) {
    const text = ownText(el);
    const style = win.getComputedStyle(el);
    if (text === '' || isHidden(style)) {
      continue;
    }
    const shown = text.slice(0, SNIPPET_CHARS);
    const fontPx = roundTo(parseFloat(style.fontSize), 1);
    const box = el.getBoundingClientRect();
    const sides = sidesOutside(box, origin, size);

    fontPx < minPx && facts.push({ kind: 'small-text', text: shown, fontPx, minPx });
    sides.length > 0 && facts.push({ kind: 'outside-frame', text: shown, sides });
    sides.length === 0 && isCutByParent(win, el, box, frame) && facts.push({ kind: 'cut-text', text: shown });

    const ink = parseColor(style.color);
    const ground = backgroundOf(win, el, frame);
    if (!ink || !ground) {
      continue;
    }
    const large = fontPx >= LARGE_TEXT_PX || (fontPx >= LARGE_BOLD_TEXT_PX && Number(style.fontWeight) >= BOLD_WEIGHT);
    const minRatio = large ? MIN_CONTRAST_LARGE : MIN_CONTRAST;
    const ratio = contrastOf(blend(ink.rgb, ink.alpha, ground), ground);
    ratio < minRatio && facts.push({ kind: 'low-contrast', text: shown, ratio: roundTo(ratio, 2), minRatio, color: rgbText(ink.rgb), background: rgbText(ground) });
  }

  return facts.slice(0, MAX_FACTS);
}
