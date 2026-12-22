import { GUESS_ATTR, ICON_ATTR, SOURCE_ATTR } from './runtime.js';

const REACT_FIBER_PREFIX = '__reactFiber$';
const STACK_FRAME = /\(?((?:https?:\/\/[^/\s)]+)?[^\s()]*\.(?:[jt]sx?|svelte|vue)):(\d+):(\d+)\)?\s*$/;
const FRAMEWORK_FRAME = /react-jsx|react-dom|jsx-dev-runtime|node_modules/;

const format = (file, line, col) => `${file}:${line}:${col}`;

const SVELTE_LINE_BASE = { svelte4: 0, svelte5: 1 };

const svelteVersionOf = (loc) => ('char' in loc ? 'svelte4' : 'svelte5');

function svelteSource(element) {
  const loc = element.__svelte_meta?.loc;
  if (!loc) {
    return null;
  }

  const lineShift = 1 - SVELTE_LINE_BASE[svelteVersionOf(loc)];
  return format(loc.file, loc.line + lineShift, loc.column + 1);
}

function fiberOf(element) {
  const key = Object.keys(element).find((name) => name.startsWith(REACT_FIBER_PREFIX));
  return key ? element[key] : null;
}

const COMPONENT_TAGS = new Set([0, 1, 11, 14, 15]);
const FUNCTION_MARK = { $fn: true };
const JSX_MARK = { $jsx: true };
const isElement = (value) => Boolean(value) && typeof value === 'object' && Boolean(value.$$typeof);
const dateMark = (date) => ({ $date: date.toISOString() });
const MAX_PROP_DEPTH = 4;

function componentName(type) {
  return typeof type === 'function' ? type.displayName || type.name : type?.displayName || type?.render?.name || componentName(type?.type) || '';
}

function plain(value, depth) {
  if (typeof value === 'function') {
    return FUNCTION_MARK;
  }
  if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
    return value;
  }
  if (value instanceof Date) {
    return dateMark(value);
  }
  if (typeof value !== 'object' || value.$$typeof || value.nodeType) {
    return undefined;
  }
  if (depth >= MAX_PROP_DEPTH) {
    throw new RangeError('too deep');
  }
  if (Array.isArray(value)) {
    return value.map((item) => plain(item, depth + 1) ?? null);
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    return undefined;
  }
  return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => {
    const kept = plain(item, depth + 1);
    return kept === undefined ? [] : [[key, kept]];
  }));
}

function plainProp(value) {
  try {
    return plain(value, 0);
  } catch {
    return undefined;
  }
}

const plainProps = (props) => Object.fromEntries(Object.entries(props ?? {}).flatMap(([name, value]) => {
  const kept = isElement(value) ? JSX_MARK : plainProp(value);
  return kept === undefined ? [] : [[name, kept]];
}));

function componentFiberOf(element) {
  let fiber = fiberOf(element);
  while (fiber && !COMPONENT_TAGS.has(fiber.tag)) {
    fiber = fiber.return;
  }
  return fiber;
}

export const reactTypeOf = (element) => componentFiberOf(element)?.type ?? null;

export function reactMountOf(element) {
  const fiber = componentFiberOf(element);
  return fiber ? { name: componentName(fiber.type), props: plainProps(fiber.memoizedProps) } : null;
}

function vueMountOf(element) {
  const instance = element.__vueParentComponent;
  return instance ? { name: '', props: plainProps(instance.props) } : null;
}

function svelteMountOf(element) {
  return element.__svelte_meta ? { name: '', props: {} } : null;
}

const ASTRO_FILE = /\.astro:\d+:\d+$/;

function astroMountOf(element) {
  return ASTRO_FILE.test(element.getAttribute(SOURCE_ATTR) ?? '') ? { name: '', props: {} } : null;
}

const MOUNTERS = [reactMountOf, vueMountOf, svelteMountOf, astroMountOf];

export function mountOf(element) {
  for (const read of MOUNTERS) {
    const mount = read(element);
    if (mount) {
      return mount;
    }
  }
  return null;
}

function stackSource(stack) {
  for (const frame of String(stack).split('\n').slice(1)) {
    const match = STACK_FRAME.exec(frame);
    if (match && !FRAMEWORK_FRAME.test(frame)) {
      return format(match[1].replace(/^https?:\/\/[^/]+/, ''), match[2], match[3]);
    }
  }
  return null;
}

function reactCompiledSource(element) {
  const legacy = fiberOf(element)?._debugSource;
  return legacy ? format(legacy.fileName, legacy.lineNumber, legacy.columnNumber) : null;
}

function reactStackSource(element) {
  const stack = fiberOf(element)?._debugStack;
  return stack ? stackSource(stack.stack) : null;
}

function vueSource(element) {
  const file = element.__vueParentComponent?.type?.__file;
  return file ? format(file, 1, 0) : null;
}

const READERS = [
  { read: svelteSource, exact: true },
  { read: reactCompiledSource, exact: true },
  { read: reactStackSource, exact: false },
  { read: vueSource, exact: false }
];

const watchers = new WeakMap();

function changedSince(doc) {
  let watch = watchers.get(doc);
  if (!watch) {
    watch = { dirty: true, observer: null };
    watch.observer = new doc.defaultView.MutationObserver(() => (watch.dirty = true));
    watch.observer.observe(doc.body, { childList: true, subtree: true });
    watchers.set(doc, watch);
  }

  const changed = watch.dirty || watch.observer.takeRecords().length > 0;
  watch.dirty = false;

  return changed;
}

export function stampSources(doc) {
  if (!changedSince(doc)) {
    return;
  }

  for (const element of doc.body.querySelectorAll(`*:not([${SOURCE_ATTR}])`)) {
    if (element.parentElement?.closest(`[${ICON_ATTR}]`)) {
      continue;
    }
    for (const { read, exact } of READERS) {
      const source = read(element);
      if (!source) {
        continue;
      }
      element.setAttribute(SOURCE_ATTR, source);
      if (!exact) {
        element.setAttribute(GUESS_ATTR, '');
      }
      break;
    }
  }
}
