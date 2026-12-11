import { waitQuiet } from './quiet.js';
import { SOURCE_ATTR } from './runtime.js';

export const REPLAY = 'feega:replay';
export const REPLAYED = 'feega:replayed';

const Kind = { Input: 'input', Navigate: 'navigate' };

function visible(element) {
  return !element.hidden && element.getAttribute('aria-hidden') !== 'true' && !element.closest('[hidden]');
}

function elementOf(doc, src) {
  if (!src) {
    return null;
  }

  return [...doc.querySelectorAll(`[${SOURCE_ATTR}="${src}"]`)].find(visible) ?? null;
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
  const element = elementOf(win.document, step.src);
  if (!element) {
    return false;
  }
  if (step.kind === Kind.Input) {
    type(win, element, step.value ?? '');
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
