import { SOURCE_ATTR, pageElementOf, rectOf } from './runtime.js';
import { nextFrame } from './rest.js';

const FRAME_MS = 16;
const ELEMENT_NODE = 1;
const TRACKED_ATTRIBUTES = ['class', 'style', 'hidden', 'open', 'dir', 'data-state', SOURCE_ATTR];

const sameRect = (a, b) => a && b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

const lineOf = (source) => source.slice(0, source.lastIndexOf(':') + 1);

const add = (map, key, element) => (map.has(key) ? map.get(key).push(element) : map.set(key, [element]));

const holdsSource = (node) => node.nodeType === ELEMENT_NODE && (node.hasAttribute(SOURCE_ATTR) || node.querySelector(`[${SOURCE_ATTR}]`) !== null);

export const movesSource = ({ type, attributeName, addedNodes, removedNodes }) => (type === 'attributes' ? attributeName === SOURCE_ATTR : [...addedNodes, ...removedNodes].some(holdsSource));

export function trackRects(win, send, changed = () => undefined) {
  const doc = win.document;
  const followed = new Map();
  const last = new Map();
  let queued = false;
  let sizes = null;
  let watched = new Set();
  let known = null;
  let held = false;

  function readPage() {
    const page = { exact: new Map(), line: new Map() };
    for (const element of doc.querySelectorAll(`[${SOURCE_ATTR}]`)) {
      const source = element.getAttribute(SOURCE_ATTR);
      add(page.exact, source, element);
      add(page.line, lineOf(source), element);
    }

    return page;
  }

  function selected(selector) {
    try {
      return doc.querySelector(selector);
    } catch {
      return null;
    }
  }

  const elementOf = ({ source, index, selector }) => {
    if (selector) {
      return selected(selector);
    }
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
    sizes ??= new win.ResizeObserver(moved);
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
    if (followed.size > 0 && doc.body) {
      elements.add(doc.body);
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
    moved();
  });
  changes.observe(doc.documentElement, { attributes: true, attributeFilter: TRACKED_ATTRIBUTES, childList: true, characterData: true, subtree: true });

  function moved() {
    changed();
    schedule();
  }

  win.addEventListener('scroll', schedule, { capture: true, passive: true });
  win.addEventListener('resize', moved);
  win.addEventListener('load', moved, { capture: true });

  return {
    find: elementOf,

    follow(slot, source, index = 0, selector = null) {
      if (source || selector) {
        followed.set(slot, { source, index, selector });
      } else {
        followed.delete(slot);
      }
      last.delete(slot);
      schedule();
    },

    hold() {
      held = true;
    },

    release() {
      held = false;
      measure();
      changed();
    }
  };
}
