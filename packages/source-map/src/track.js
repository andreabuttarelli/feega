import { GLUED_ATTR, SOURCE_ATTR, pageElementOf, rectOf } from './runtime.js';
import { nextFrame } from './rest.js';

const FRAME_MS = 16;
const ELEMENT_NODE = 1;
const UNGLUE_MS = 50;

const sameRect = (a, b) => a && b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

const lineOf = (source) => source.slice(0, source.lastIndexOf(':') + 1);

const add = (map, key, element) => (map.has(key) ? map.get(key).push(element) : map.set(key, [element]));

const holdsSource = (node) => node.nodeType === ELEMENT_NODE && (node.hasAttribute(SOURCE_ATTR) || node.querySelector(`[${SOURCE_ATTR}]`) !== null);

export const movesSource = ({ type, attributeName, addedNodes, removedNodes }) => (type === 'attributes' ? attributeName === SOURCE_ATTR : [...addedNodes, ...removedNodes].some(holdsSource));

export function trackRects(win, send) {
  const doc = win.document;
  const followed = new Map();
  const last = new Map();
  let queued = false;
  let sizes = null;
  let watched = new Set();
  let known = null;
  let held = false;
  let gluedSheet = null;

  function readPage() {
    const page = { exact: new Map(), line: new Map() };
    for (const element of doc.querySelectorAll(`[${SOURCE_ATTR}]`)) {
      const source = element.getAttribute(SOURCE_ATTR);
      add(page.exact, source, element);
      add(page.line, lineOf(source), element);
    }

    return page;
  }

  const elementOf = ({ source, index }) => {
    const root = pageElementOf(doc, source);
    if (root) {
      return root;
    }
    known ??= readPage();
    const found = known.exact.get(source) ?? known.line.get(lineOf(source)) ?? [];

    return found[index] ?? found[0] ?? null;
  };

  function watch(elements) {
    if (!win.ResizeObserver) {
      return;
    }
    sizes ??= new win.ResizeObserver(schedule);
    for (const element of watched) {
      if (!elements.has(element)) {
        sizes.unobserve(element);
      }
    }
    for (const element of elements) {
      if (!watched.has(element)) {
        sizes.observe(element);
      }
    }
    watched = elements;
  }

  function measure() {
    queued = false;
    forget(changes.takeRecords());
    if (held) {
      return;
    }
    const elements = new Set();
    for (const [slot, target] of followed) {
      const element = elementOf(target);
      if (element) {
        elements.add(element);
      }
      const rect = element ? rectOf(element) : null;
      if (sameRect(rect, last.get(slot)) || (rect === null && last.get(slot) === null)) {
        continue;
      }
      last.set(slot, rect);
      send(slot, rect);
    }
    watch(elements);
  }

  function schedule() {
    if (queued || held) {
      return;
    }
    queued = true;
    (nextFrame(win) ?? ((run) => win.setTimeout(run, FRAME_MS)))(measure);
  }

  function forget(records) {
    if (known && records.some(movesSource)) {
      known = null;
    }
  }

  const changes = new win.MutationObserver((records) => {
    forget(records);
    schedule();
  });
  changes.observe(doc.documentElement, { attributes: true, childList: true, characterData: true, subtree: true });

  function paintGlue(outline) {
    if (!gluedSheet) {
      gluedSheet = new win.CSSStyleSheet();
      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, gluedSheet];
    }
    gluedSheet.replaceSync(`[${GLUED_ATTR}]{outline:${outline}!important;outline-offset:0!important}`);
  }

  function glue() {
    forget(changes.takeRecords());
    const outlined = [...followed.values()].filter((target) => target.outline);
    const elements = outlined.map(elementOf).filter((element) => element !== null);
    if (elements.length === 0) {
      return;
    }
    paintGlue(outlined[0].outline);
    elements.forEach((element) => element.setAttribute(GLUED_ATTR, ''));
  }

  function unglue() {
    win.setTimeout(() => held || doc.querySelectorAll(`[${GLUED_ATTR}]`).forEach((element) => element.removeAttribute(GLUED_ATTR)), UNGLUE_MS);
  }

  win.addEventListener('scroll', schedule, { capture: true, passive: true });
  win.addEventListener('resize', schedule);
  win.addEventListener('load', schedule, { capture: true });

  return {
    follow(slot, source, index = 0, outline = null) {
      if (source) {
        followed.set(slot, { source, index, outline });
      } else {
        followed.delete(slot);
      }
      last.delete(slot);
      schedule();
    },

    hold() {
      held = true;
      glue();
    },

    release() {
      held = false;
      measure();
      unglue();
    }
  };
}
