import { QUIET_CAP_MS, QUIET_MS, waitQuiet } from './quiet.js';
import { NAVIGATION_CAP_MS, NAVIGATION_POLL_MS, leavesPage as leaves } from './navigation.js';
import { SOURCE_ATTR } from './runtime.js';

export const RECORD = 'feega:record';
export const STEP = 'feega:step';
export const STEP_QUIET = 'feega:step:quiet';
export { QUIET_CAP_MS, QUIET_MS };
export { NAVIGATION_CAP_MS, NAVIGATION_POLL_MS };
const TYPING_PAUSE_MS = 600;
const MASK = '••••';
const VALUE_MAX = 60;
const SECRET_TYPES = new Set(['password', 'email', 'tel']);
const SECRET_NAME = /pass|email|mail|phone|tel|card|cvv|cvc|iban|ssn|secret|token/i;
const CONTROLS = 'a[href], button, [role="button"], [role="tab"], [role="menuitem"], summary, input[type="submit"], input[type="button"], input[type="checkbox"], input[type="radio"], select, [aria-haspopup], [aria-expanded]';
const FIELDS = 'input:not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"]), textarea, select';

const Kind = { Click: 'click', Submit: 'submit', Input: 'input', Open: 'open' };
const Wait = { Quiet: 'quiet', Arrival: 'arrival' };

const opens = (element) => element.hasAttribute('aria-haspopup') || element.hasAttribute('aria-expanded') || element.tagName === 'SUMMARY';

const textOf = (element) => (element.getAttribute('aria-label') || element.textContent || element.getAttribute('title') || element.getAttribute('placeholder') || element.value || '').trim().replace(/\s+/g, ' ');

const srcOf = (element) => element.closest(`[${SOURCE_ATTR}]`)?.getAttribute(SOURCE_ATTR) ?? null;

function repeatOf(element) {
  const tagged = element.closest(`[${SOURCE_ATTR}]`);
  if (!tagged) {
    return {};
  }
  const same = [...element.ownerDocument.querySelectorAll(`[${SOURCE_ATTR}="${tagged.getAttribute(SOURCE_ATTR)}"]`)];

  return same.length > 1 ? { nth: same.indexOf(tagged) } : {};
}

export function actionOf(target) {
  const control = target?.closest?.(CONTROLS);
  if (!control) {
    return null;
  }

  return { kind: opens(control) ? Kind.Open : Kind.Click, text: textOf(control), src: srcOf(control), element: control };
}

function rectOf(element) {
  const box = element.getBoundingClientRect();

  return { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height) };
}

const isSubmitButton = (element) => (element.tagName === 'BUTTON' && (element.getAttribute('type') ?? 'submit') === 'submit' && element.form !== null) || (element.tagName === 'INPUT' && element.type === 'submit');

function valueOf(field) {
  if (SECRET_TYPES.has(field.type) || SECRET_NAME.test(field.name ?? '')) {
    return MASK;
  }
  const value = field.value ?? '';

  return value.length > VALUE_MAX ? `${value.slice(0, VALUE_MAX - 1)}…` : value;
}

const labelledText = (field) => textOf({ getAttribute: (name) => field.getAttribute(name) || (field.labels?.[0]?.textContent ?? '') || (name === 'placeholder' ? '' : field.getAttribute('name')), textContent: '', value: '' });

export function recorderOf(win, report) {
  const doc = win.document;
  let on = false;
  let cancelQuiet = () => undefined;
  let quietPending = false;
  let navigating = null;
  let poll = null;
  let settledUrl = '';
  const typing = new Map();
  let pressed = null;
  const urlOf = () => `${win.location.pathname}${win.location.search}`;

  function reportQuiet() {
    quietPending = false;
    settledUrl = urlOf();
    report({ type: STEP_QUIET, url: settledUrl, viewport: { w: win.innerWidth, h: win.innerHeight }, scroll: Math.round(win.scrollY) });
  }

  function awaitQuiet() {
    cancelQuiet();
    quietPending = true;
    cancelQuiet = waitQuiet(win, reportQuiet);
  }

  function awaitArrival() {
    cancelQuiet();
    cancelQuiet = () => undefined;
    quietPending = true;
    navigating = { from: urlOf(), polls: 0 };
  }

  function flushArrival() {
    if (navigating) {
      navigating = null;
      reportQuiet();
    }
  }

  function tick() {
    if (navigating) {
      navigating.polls += 1;
      if (urlOf() !== navigating.from || navigating.polls * NAVIGATION_POLL_MS >= NAVIGATION_CAP_MS) {
        navigating = null;
        awaitQuiet();
      }
      return;
    }
    if (!quietPending && urlOf() !== settledUrl) {
      awaitQuiet();
    }
  }

  function step(kind, text, element, value, wait = Wait.Quiet) {
    flushArrival();
    const found = { kind, text, src: srcOf(element), ...repeatOf(element), rect: rectOf(element), scroll: Math.round(win.scrollY), url: urlOf() };
    report({ type: STEP, step: value === undefined ? found : { ...found, value } });
    wait === Wait.Arrival ? awaitArrival() : awaitQuiet();
  }

  const leavesPage = (element) => leaves(win, element);

  function onClick(event) {
    if (!on) {
      return;
    }
    const action = actionOf(event.target) ?? actionOf(pressed);
    pressed = null;
    if (!action || isSubmitButton(action.element)) {
      return;
    }
    step(action.kind, action.text, action.element, undefined, leavesPage(action.element) ? Wait.Arrival : Wait.Quiet);
  }

  function onPress(event) {
    pressed = event.target;
  }

  function onSubmit(event) {
    if (!on) {
      return;
    }
    const form = event.target;
    const button = form.querySelector?.('button[type="submit"], button:not([type]), input[type="submit"]');
    step(Kind.Submit, textOf(button ?? form) || form.getAttribute('name') || 'form', button ?? form, undefined, Wait.Arrival);
    win.setTimeout(() => {
      if (event.defaultPrevented && navigating) {
        navigating = null;
        awaitQuiet();
      }
    }, 0);
  }

  function onInput(event) {
    const field = event.target;
    if (!on || !field.matches?.(FIELDS)) {
      return;
    }
    win.clearTimeout(typing.get(field));
    typing.set(field, win.setTimeout(() => {
      typing.delete(field);
      step(Kind.Input, labelledText(field), field, valueOf(field));
    }, TYPING_PAUSE_MS));
  }

  function onScroll() {
    if (on && !navigating) {
      awaitQuiet();
    }
  }

  win.addEventListener('scroll', onScroll, { passive: true });
  doc.addEventListener('pointerdown', onPress, true);
  doc.addEventListener('click', onClick, true);
  doc.addEventListener('submit', onSubmit, true);
  doc.addEventListener('input', onInput, true);

  return {
    start({ quiet = false } = {}) {
      on = true;
      settledUrl = urlOf();
      poll = win.setInterval(tick, NAVIGATION_POLL_MS);
      if (quiet) {
        awaitQuiet();
      }
    },
    stop() {
      on = false;
      win.clearInterval(poll);
      navigating = null;
      quietPending = false;
      cancelQuiet();
      for (const timer of typing.values()) {
        win.clearTimeout(timer);
      }
      typing.clear();
    }
  };
}
