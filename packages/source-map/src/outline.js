import { SOURCE_ATTR } from './runtime.js';

export const OUTLINE = 'feega:outline';
export const OUTLINED = 'feega:outlined';

const SCAN_CAP = 4000;
const TEXT_CAP = 60;
const ELEMENT_NODE_TEXT = 3;
const PAINTLESS = 'rgba(0, 0, 0, 0)';
const CANVAS = 'rgb(255, 255, 255)';
const HEADING = /^h([1-6])$/;

const ROLE_OF_TAG = {
  a: 'link',
  button: 'button',
  img: 'image',
  input: 'field',
  textarea: 'field',
  select: 'field',
  header: 'header',
  nav: 'nav',
  main: 'main',
  section: 'section',
  article: 'section',
  aside: 'aside',
  footer: 'footer',
  form: 'form',
  li: 'item'
};

const LABELLED = new Set(['link', 'button', 'image', 'field', 'item']);
const STRUCTURAL = new Set(['header', 'nav', 'main', 'section', 'aside', 'footer', 'form']);

const clean = (text) => (text ?? '').replace(/\s+/g, ' ').trim().slice(0, TEXT_CAP);

const ownText = (element) =>
  clean(
    [...element.childNodes]
      .filter((node) => node.nodeType === ELEMENT_NODE_TEXT)
      .map((node) => node.textContent)
      .join('')
  );

function roleOf(element, own) {
  const tag = element.tagName.toLowerCase();
  const heading = HEADING.exec(tag);
  if (heading) {
    return { role: 'heading', level: Number(heading[1]) };
  }
  if (ROLE_OF_TAG[tag]) {
    return { role: ROLE_OF_TAG[tag] };
  }

  return own === '' ? null : { role: 'text' };
}

function textOf(element, role, own) {
  if (role === 'image') {
    return clean(element.getAttribute('alt'));
  }
  if (role === 'field') {
    return clean(element.getAttribute('placeholder') ?? element.getAttribute('aria-label') ?? element.getAttribute('name'));
  }
  if (STRUCTURAL.has(role)) {
    return '';
  }

  return LABELLED.has(role) || role === 'heading' ? clean(element.textContent) : own;
}

function visible(win, element, rect) {
  const style = win.getComputedStyle(element);

  return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
}

function backgroundOf(win, element) {
  for (let node = element; node; node = node.parentElement) {
    const color = win.getComputedStyle(node).backgroundColor;
    if (color && color !== PAINTLESS && color !== 'transparent') {
      return color;
    }
  }

  return CANVAS;
}

const pixels = (value) => {
  const number = Number.parseFloat(value);

  return Number.isFinite(number) ? Math.round(number * 10) / 10 : null;
};

function fontOf(style) {
  const family = (style.fontFamily.split(',')[0] ?? '').replace(/["']/g, '').trim();

  return { family, size: pixels(style.fontSize), weight: String(style.fontWeight), line: pixels(style.lineHeight) };
}

const boxOf = (win, rect) => ({ x: Math.round(rect.left + (win.scrollX || 0)), y: Math.round(rect.top + (win.scrollY || 0)), w: Math.round(rect.width), h: Math.round(rect.height) });

export function outlineOf(win, { cap }) {
  const doc = win.document;
  const found = [];

  for (const element of [...doc.body.querySelectorAll('*')].slice(0, SCAN_CAP)) {
    const own = ownText(element);
    const named = roleOf(element, own);
    const rect = element.getBoundingClientRect();
    if (!named || !visible(win, element, rect)) {
      continue;
    }
    const style = win.getComputedStyle(element);
    found.push({
      role: named.role,
      ...(named.level ? { level: named.level } : {}),
      text: textOf(element, named.role, own),
      box: boxOf(win, rect),
      color: style.color,
      background: backgroundOf(win, element),
      font: fontOf(style),
      src: element.closest(`[${SOURCE_ATTR}]`)?.getAttribute(SOURCE_ATTR) ?? null
    });
  }

  return {
    page: { title: doc.title, width: win.innerWidth, height: doc.documentElement.scrollHeight, viewportHeight: win.innerHeight },
    elements: found.slice(0, cap),
    omitted: Math.max(found.length - cap, 0)
  };
}
