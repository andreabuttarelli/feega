import { stampSources } from './framework-meta.js';
import { hoverOn } from './hover.js';
import { waitQuiet } from './quiet.js';
import { SOURCE_ATTR } from './runtime.js';

export const REPLAY = 'feega:replay';
export const REPLAYED = 'feega:replayed';
export const OPEN_PATH = 'feega:open-path';
export const PATH_OPENED = 'feega:path-opened';

const Kind = { Input: 'input', Navigate: 'navigate', Hover: 'hover' };

const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function visible(element) {
  return !element.hidden && element.getAttribute('aria-hidden') !== 'true' && !element.closest('[hidden]');
}

function elementOf(doc, src, nth) {
  if (!src) {
    return null;
  }
  const same = [...doc.querySelectorAll(`[${SOURCE_ATTR}="${src}"]`)];

  return Number.isInteger(nth) ? (same[nth] ?? null) : (same.find(visible) ?? null);
}

function type(win, element, value) {
  const proto = Object.getPrototypeOf(element);
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(element, value);
  element.dispatchEvent(new win.Event('input', { bubbles: true }));
  element.dispatchEvent(new win.Event('change', { bubbles: true }));
}

export function performStep(win, step) {
  if (step.kind === Kind.Navigate) {
    return true;
  }
  stampSources(win.document);
  const element = elementOf(win.document, step.src, step.nth);
  if (!element) {
    return false;
  }
  if (step.kind === Kind.Input) {
    if (!FIELDS.has(element.tagName)) {
      return false;
    }
    type(win, element, step.value ?? '');
    return true;
  }
  if (step.kind === Kind.Hover) {
    hoverOn(win, element);
    return true;
  }
  element.click();

  return true;
}

export function replayStep(win, step, done) {
  const ok = performStep(win, step);
  if (!ok) {
    done({ ok, url: `${win.location.pathname}${win.location.search}` });
    return;
  }
  waitQuiet(win, () => done({ ok, url: `${win.location.pathname}${win.location.search}` }));
}

export function openPath(win, steps, done) {
  const [step, ...rest] = steps;
  if (!step) {
    done({ ok: true });
    return;
  }
  if (!performStep(win, step)) {
    done({ ok: false });
    return;
  }
  waitQuiet(win, () => openPath(win, rest, done));
}
