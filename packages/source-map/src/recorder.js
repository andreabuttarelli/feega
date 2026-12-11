import { SOURCE_ATTR } from './runtime.js';

export const RECORD = 'feega:record';
export const STEP = 'feega:step';
export const STEP_QUIET = 'feega:step:quiet';
export const QUIET_MS = 300;
export const QUIET_CAP_MS = 3000;
const TYPING_PAUSE_MS = 600;
const MASK = '••••';
const VALUE_MAX = 60;
const SECRET_TYPES = new Set(['password', 'email', 'tel']);
const SECRET_NAME = /pass|email|mail|phone|tel|card|cvv|cvc|iban|ssn|secret|token/i;
const CONTROLS = 'a[href], button, [role="button"], [role="tab"], [role="menuitem"], summary, input[type="submit"], input[type="button"], input[type="checkbox"], input[type="radio"], select, [aria-haspopup], [aria-expanded]';
const FIELDS = 'input:not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"]), textarea, select';

const Kind = { Click: 'click', Submit: 'submit', Input: 'input', Open: 'open' };

const opens = (element) => element.hasAttribute('aria-haspopup') || element.hasAttribute('aria-expanded') || element.tagName === 'SUMMARY';

const textOf = (element) => (element.getAttribute('aria-label') || element.textContent || element.getAttribute('title') || element.getAttribute('placeholder') || element.value || '').trim().replace(/\s+/g, ' ');

const srcOf = (element) => element.closest(`[${SOURCE_ATTR}]`)?.getAttribute(SOURCE_ATTR) ?? null;

export function actionOf(target) {
  const control = target.closest?.(CONTROLS);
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
  let quietTimer = null;
  let capTimer = null;
  let observer = null;
  const typing = new Map();
  const urlOf = () => `${win.location.pathname}${win.location.search}`;

  function reportQuiet() {
    win.clearTimeout(quietTimer);
    win.clearTimeout(capTimer);
    observer?.disconnect();
    observer = null;
    report({ type: STEP_QUIET, url: urlOf() });
  }

  function awaitQuiet() {
    win.clearTimeout(quietTimer);
    win.clearTimeout(capTimer);
    observer?.disconnect();
    quietTimer = win.setTimeout(reportQuiet, QUIET_MS);
    capTimer = win.setTimeout(reportQuiet, QUIET_CAP_MS);
    observer = new win.MutationObserver(() => {
      win.clearTimeout(quietTimer);
      quietTimer = win.setTimeout(reportQuiet, QUIET_MS);
    });
    observer.observe(doc, { subtree: true, childList: true, attributes: true, characterData: true });
  }

  function step(kind, text, element, value) {
    const found = { kind, text, src: srcOf(element), rect: rectOf(element), url: urlOf() };
    report({ type: STEP, step: value === undefined ? found : { ...found, value } });
    awaitQuiet();
  }

  function onClick(event) {
    if (!on) {
      return;
    }
    const action = actionOf(event.target);
    if (!action || isSubmitButton(action.element)) {
      return;
    }
    step(action.kind, action.text, action.element);
  }

  function onSubmit(event) {
    if (!on) {
      return;
    }
    const form = event.target;
    const button = form.querySelector?.('button[type="submit"], button:not([type]), input[type="submit"]');
    step(Kind.Submit, textOf(button ?? form) || form.getAttribute('name') || 'form', button ?? form);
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

  doc.addEventListener('click', onClick, true);
  doc.addEventListener('submit', onSubmit, true);
  doc.addEventListener('input', onInput, true);

  return {
    start({ quiet = false } = {}) {
      on = true;
      if (quiet) {
        awaitQuiet();
      }
    },
    stop() {
      on = false;
      win.clearTimeout(quietTimer);
      win.clearTimeout(capTimer);
      observer?.disconnect();
      for (const timer of typing.values()) {
        win.clearTimeout(timer);
      }
      typing.clear();
    }
  };
}
