import { SOURCE_ATTR } from './runtime.js';
import { viewportTiedOf } from './site-viewport.js';

const SCAN_CAP = 4000;
const LIST_CAP = 8;
const TEXT_CAP = 60;
const PHONE_WIDTH = 480;
const FINGER_PX = 44;
const TEXT_TAGS = 'h1, h2, h3, h4, h5, h6, p, li, a, button, span, label, blockquote, figcaption';
const COPY_TAGS = 'h1, h2, h3, p, li, button, a';
const ACTION_TAGS = 'a, button, [role="button"]';
const GROUPS = 'section, header, footer, form, nav, [role="dialog"]';
const UNFILLED = /^(transparent|rgba\(0, 0, 0, 0\)|rgb\(255, 255, 255\)|rgb\(0, 0, 0\))$/;

const SLOP = ['innovative', 'cutting-edge', 'seamless', 'unlock', 'revolutionize', 'game-changer', 'next-generation', 'synergy', 'leverage', 'world-class', 'best-in-class', 'empower', 'elevate', 'supercharge', 'robust', 'holistic', 'state-of-the-art'];
const SLOP_PATTERN = new RegExp(`\\b(${SLOP.join('|')})\\w*`, 'gi');

const sourceOf = (element) => element.closest(`[${SOURCE_ATTR}]`)?.getAttribute(SOURCE_ATTR) ?? null;

const textOf = (element) => (element.textContent ?? '').replace(/\s+/g, ' ').trim();

const clipped = (text) => (text.length > TEXT_CAP ? `${text.slice(0, TEXT_CAP).replace(/\s+\S*$/, '')}…` : text);

const all = (doc, selector) => [...doc.body.querySelectorAll(selector)].slice(0, SCAN_CAP);

function titlesOf(doc) {
  return all(doc, 'h1').map((title) => {
    const text = textOf(title);
    const style = doc.defaultView.getComputedStyle(title);

    return { src: sourceOf(title), words: text.split(' ').filter(Boolean).length, text: clipped(text), size: Math.round(parseFloat(style.fontSize)), weight: Number(style.fontWeight), color: style.color };
  });
}

function crowdedOf(win) {
  const filled = all(win.document, ACTION_TAGS).map((action) => ({ action, fill: win.getComputedStyle(action).backgroundColor })).filter(({ fill }) => fill && !UNFILLED.test(fill));
  const counts = new Map();
  for (const { fill } of filled) {
    counts.set(fill, (counts.get(fill) ?? 0) + 1);
  }
  const accent = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const groups = new Map();
  for (const { action, fill } of filled) {
    if (fill !== accent) {
      continue;
    }
    const group = action.closest(GROUPS) ?? win.document.body;
    groups.set(group, (groups.get(group) ?? 0) + 1);
  }

  return [...groups.entries()].filter(([, count]) => count > 1).map(([group, count]) => ({ src: sourceOf(group), count })).slice(0, LIST_CAP);
}

function typeOf(win) {
  const fonts = new Set();
  const sizes = new Set();
  for (const element of all(win.document, TEXT_TAGS)) {
    if (!textOf(element)) {
      continue;
    }
    const style = win.getComputedStyle(element);
    const family = style.fontFamily.split(',')[0]?.replace(/["']/g, '').trim().toLowerCase();
    if (family) {
      fonts.add(family);
    }
    const size = parseFloat(style.fontSize);
    if (size) {
      sizes.add(Math.round(size));
    }
  }

  return { fonts: [...fonts], sizes: [...sizes].sort((a, b) => a - b) };
}

function slopOf(doc) {
  return all(doc, COPY_TAGS)
    .filter((element) => !element.querySelector(COPY_TAGS))
    .flatMap((element) => {
      const text = textOf(element);
      const words = [...new Set((text.match(SLOP_PATTERN) ?? []).map((word) => SLOP.find((slop) => word.toLowerCase().startsWith(slop)) ?? word.toLowerCase()))];

      return words.length ? [{ src: sourceOf(element), words, text: clipped(text) }] : [];
    })
    .slice(0, LIST_CAP);
}

const noAltOf = (doc) => all(doc, 'img:not([alt])').map(sourceOf).slice(0, LIST_CAP);

function smallTargetsOf(win) {
  if (win.innerWidth > PHONE_WIDTH) {
    return [];
  }

  return all(win.document, ACTION_TAGS)
    .flatMap((action) => {
      const rect = action.getBoundingClientRect();
      const small = rect.width > 0 && rect.height > 0 && (rect.width < FINGER_PX || rect.height < FINGER_PX);

      return small ? [{ src: sourceOf(action), text: clipped(textOf(action)), w: Math.round(rect.width), h: Math.round(rect.height) }] : [];
    })
    .slice(0, LIST_CAP);
}

const lookOf = (win, element) => {
  const style = win.getComputedStyle(element);

  return { src: sourceOf(element), text: clipped(textOf(element)), size: Math.round(parseFloat(style.fontSize)), weight: Number(style.fontWeight), color: style.color, radius: Math.round(parseFloat(style.borderTopLeftRadius) || 0), fill: UNFILLED.test(style.backgroundColor) ? 'none' : style.backgroundColor, border: parseFloat(style.borderTopWidth) > 0 ? style.borderTopColor : 'none' };
};

const visible = (element) => {
  const rect = element.getBoundingClientRect();

  return rect.width > 0 && rect.height > 0 && textOf(element) !== '';
};

const isFilled = (look) => look.fill !== 'none';

function buttonsOf(win) {
  const looks = all(win.document, 'button, [role="button"]').filter(visible).map((button) => lookOf(win, button));
  const filled = looks.filter(isFilled);

  return { mainButton: filled[0], secondButton: looks.find((look) => !isFilled(look)) };
}

function rolesOf(win) {
  const doc = win.document;
  const title = [...all(doc, 'h1')].find(visible);
  const section = [...all(doc, 'h2')].find(visible);
  const field = [...all(doc, 'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea, select')].find((one) => one.getBoundingClientRect().width > 0);
  const roles = { pageTitle: title && lookOf(win, title), sectionTitle: section && lookOf(win, section), field: field && lookOf(win, field), ...buttonsOf(win) };

  return Object.fromEntries(Object.entries(roles).filter(([, look]) => look));
}

export function designFactsOf(win, { tied = true } = {}) {
  const viewportTied = tied ? viewportTiedOf(win) : [];

  return { roles: rolesOf(win), titles: titlesOf(win.document), crowded: crowdedOf(win), ...typeOf(win), slop: slopOf(win.document), noAlt: noAltOf(win.document), smallTargets: smallTargetsOf(win), viewportTied };
}
