import { SOURCE_ATTR } from './runtime.js';

const SHORT_SCREEN = 800;
const TALL_SCREEN = 1200;
const STEP = TALL_SCREEN - SHORT_SCREEN;
const TIED_GROWTH = STEP / 2;
const LIST_CAP = 8;
const OFFSCREEN = 'position:fixed;left:-100000px;top:0;border:0;visibility:hidden;pointer-events:none';
const NO_SCROLLBAR = 'html{scrollbar-width:none}html::-webkit-scrollbar{display:none}';
const OWN_SIZE_RESET = [['height', 'auto'], ['min-height', '0']];

const sourceOf = (element) => element.closest(`[${SOURCE_ATTR}]`)?.getAttribute(SOURCE_ATTR) ?? null;

const descendants = (doc) => [...doc.body.querySelectorAll('*')];

function cssOf(doc) {
  const sheets = [...doc.styleSheets, ...(doc.adoptedStyleSheets ?? [])];

  return sheets
    .map((sheet) => {
      try {
        return [...sheet.cssRules].map((rule) => rule.cssText).join('\n');
      } catch {
        return '';
      }
    })
    .join('\n');
}

function copyAt(win, root, css, height) {
  const doc = win.document;
  const frame = doc.createElement('iframe');
  frame.style.cssText = `${OFFSCREEN};width:${win.innerWidth}px;height:${height}px`;
  doc.documentElement.appendChild(frame);

  const copy = frame.contentDocument;
  copy.open();
  copy.write('<!doctype html><html><head></head><body></body></html>');
  copy.close();

  const html = copy.importNode(root, true);
  html.querySelectorAll('head link[rel~="stylesheet"], head style').forEach((node) => node.remove());
  html.querySelectorAll('iframe[src]').forEach((node) => node.removeAttribute('src'));
  const style = copy.createElement('style');
  style.textContent = `${css}\n${NO_SCROLLBAR}`;
  (html.querySelector('head') ?? html).appendChild(style);
  copy.replaceChild(html, copy.documentElement);

  return { frame, elements: descendants(copy) };
}

const heightOf = (element) => element.getBoundingClientRect().height;

function ownSizeIsTied(element) {
  const before = heightOf(element);
  const saved = OWN_SIZE_RESET.map(([name]) => [name, element.style.getPropertyValue(name), element.style.getPropertyPriority(name)]);
  OWN_SIZE_RESET.forEach(([name, value]) => element.style.setProperty(name, value, 'important'));
  const after = heightOf(element);
  saved.forEach(([name, value, priority]) => element.style.setProperty(name, value, priority));

  return before - after >= TIED_GROWTH;
}

export function viewportTiedOf(win) {
  const doc = win.document;
  const originals = descendants(doc);
  const root = doc.documentElement.cloneNode(true);
  const css = cssOf(doc);
  const short = copyAt(win, root, css, SHORT_SCREEN);
  const tall = copyAt(win, root, css, TALL_SCREEN);

  try {
    const owners = tall.elements.flatMap((element, i) => {
      const growth = Math.round(heightOf(element) - heightOf(short.elements[i]));

      return growth >= TIED_GROWTH && ownSizeIsTied(element) ? [{ i, growth }] : [];
    });
    const outermost = owners.filter(({ i }) => !owners.some((other) => other.i !== i && tall.elements[other.i].contains(tall.elements[i])));

    return outermost.slice(0, LIST_CAP).map(({ i, growth }) => ({ src: sourceOf(originals[i]), tag: originals[i].tagName.toLowerCase(), growth }));
  } finally {
    short.frame.remove();
    tall.frame.remove();
  }
}
