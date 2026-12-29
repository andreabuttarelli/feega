import { stampSources } from './framework-meta.js';
import { hoverOff, hoverOn } from './hover.js';
import { waitQuiet } from './quiet.js';
import { SOURCE_ATTR } from './runtime.js';
import { describeStep, matchCandidates, matchStep, nameOf, selectorOf } from './step-match.js';
import { isRendered, menuToggleFor } from './rendered.js';
import { leavesPage, otherSiteOf, waitArrival } from './navigation.js';

export const REPLAY = 'feega:replay';
export const REPLAYED = 'feega:replayed';
export const OPEN_PATH = 'feega:open-path';
export const PATH_OPENED = 'feega:path-opened';

export const PathFailure = { NotFound: 'not-found', NoOpen: 'no-open' };

const FORCED_MARK = / data-feega-force="[^"]*"/g;

export const signatureOf = (doc) => doc.body.innerHTML.replace(FORCED_MARK, '');

const Kind = { Click: 'click', Submit: 'submit', Input: 'input', Navigate: 'navigate', Hover: 'hover', Scroll: 'scroll', Peek: 'peek', Locate: 'locate', Observe: 'observe', Go: 'go', Scrolls: 'scrolls', Restore: 'restore' };

const MASK = '••••';

const MASK_SAMPLES = [[/mail/, 'test@example.com'], [/tel|phone/, '5551234567'], [/^/, 'Sample123!']];

const MAX_ELEMENTS = 60;

const ACTIONABLE = 'a[href],button,input,textarea,select,[role=button]';

const ROLE_OF = { A: 'link', BUTTON: 'button', INPUT: 'input', TEXTAREA: 'input', SELECT: 'input' };

const TEXTUAL = 'a,button,input,textarea,select,label,[role=button]';

const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function visible(element) {
  return !element.hidden && element.getAttribute('aria-hidden') !== 'true' && !element.closest('[hidden]');
}

function labelsOf(element) {
  return [element.textContent, element.getAttribute('placeholder'), element.getAttribute('aria-label'), element.getAttribute('name')].map((label) => (label ?? '').trim().toLowerCase()).filter((label) => label !== '');
}

function elementByText(doc, text, nth) {
  const wanted = text.trim().toLowerCase();
  const shown = [...doc.querySelectorAll(TEXTUAL)].filter(visible);
  const exact = shown.filter((element) => labelsOf(element).includes(wanted));
  const partial = shown.filter((element) => labelsOf(element).some((label) => label.includes(wanted)));
  const found = exact.length > 0 ? exact : partial;

  return found[Number.isInteger(nth) ? nth : 0] ?? null;
}

function elementWithText(doc, text) {
  const wanted = text.trim().toLowerCase();
  const holding = [...doc.body.querySelectorAll('*')].filter((element) => visible(element) && (element.textContent ?? '').toLowerCase().includes(wanted));
  const deepest = holding.filter((element) => !holding.some((other) => other !== element && element.contains(other)));

  return deepest.find((element) => (element.textContent ?? '').trim().toLowerCase() === wanted) ?? deepest[0] ?? null;
}

function actionable(doc) {
  return [...doc.querySelectorAll(ACTIONABLE)].filter(visible);
}

function rectOf(win, element) {
  const box = element.getBoundingClientRect();

  return { x: box.left + (win.scrollX ?? 0), y: box.top + (win.scrollY ?? 0), w: box.width, h: box.height };
}

function hitOf(element) {
  const box = element.getBoundingClientRect();

  return box.width > 0 && box.height > 0 ? { x: box.left, y: box.top, w: box.width, h: box.height } : null;
}

const TEXT_CHARS = 900;

function readable(win) {
  const body = win.document.body;

  return (body.innerText ?? body.textContent ?? '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim().slice(0, TEXT_CHARS);
}

export function observeStep(win) {
  return actionable(win.document)
    .slice(0, MAX_ELEMENTS)
    .map((element, index) => ({
      ref: `e${index}`,
      text: [element.textContent, element.getAttribute('aria-label'), element.getAttribute('placeholder'), element.getAttribute('name')].map((t) => (t ?? '').trim()).find((t) => t !== '') ?? '',
      role: ROLE_OF[element.tagName] ?? 'button',
      rect: rectOf(win, element),
      ...(element.getAttribute('href') ? { href: element.getAttribute('href') } : {}),
      ...(element.tagName === 'INPUT' ? { type: element.getAttribute('type') ?? 'text' } : {})
    }));
}

function bySelector(doc, selector) {
  try {
    return doc.querySelector(selector);
  } catch {
    return null;
  }
}

function elementFor(doc, step) {
  if (step.selector) {
    return bySelector(doc, step.selector);
  }
  if (step.ref) {
    const at = /^e(\d+)$/.exec(step.ref);

    return at ? (actionable(doc)[Number(at[1])] ?? null) : null;
  }
  if (step.src || step.name) {
    return matchStep(doc, step)?.element ?? null;
  }

  return step.text ? elementByText(doc, step.text, step.nth) : null;
}

export function locateStep(win, step) {
  stampSources(win.document);
  const element = elementFor(win.document, step);
  if (!element) {
    return null;
  }

  const box = rectOf(win, element);

  return step.viewport ? { ...box, x: box.x - (win.scrollX ?? 0), y: box.y - (win.scrollY ?? 0) } : box;
}

export function typeInto(win, element, value) {
  const proto = Object.getPrototypeOf(element);
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(element, value);
  element.dispatchEvent(new win.Event('input', { bubbles: true }));
  element.dispatchEvent(new win.Event('change', { bubbles: true }));
}

function sampleOf(field) {
  const kind = `${field.type} ${field.name}`.toLowerCase();
  const sample = MASK_SAMPLES.find(([fits]) => fits.test(kind))[1];
  const long = sample.padEnd(field.minLength ?? 0, sample);

  return field.maxLength > 0 ? long.slice(0, field.maxLength) : long;
}

const wantedValue = (step, field) => (step.value === MASK ? sampleOf(field) : (step.value ?? ''));

const PRESS_EVENTS = [['pointerdown', 'PointerEvent'], ['mousedown', 'MouseEvent'], ['pointerup', 'PointerEvent'], ['mouseup', 'MouseEvent']];

function pressDown(win, element) {
  for (const [type, constructor] of PRESS_EVENTS) {
    const Event = win[constructor] ?? win.MouseEvent;
    element.dispatchEvent(new Event(type, { bubbles: true, cancelable: true, button: 0, view: win }));
  }
}

export const TYPING_RECHECK_MS = 400;
export const TYPING_CHECKS = 8;
const TYPING_STABLE = 2;

function targetOf(doc, step) {
  const found = elementFor(doc, step);

  return step.kind === Kind.Input && found?.tagName === 'LABEL' ? (found.control ?? found) : found;
}

function keepTyped(win, step, answer, done) {
  let stable = 0;
  let checks = 0;
  const check = () => {
    checks += 1;
    const field = targetOf(win.document, step);
    const wanted = field ? wantedValue(step, field) : '';
    if (field && FIELDS.has(field.tagName) && field.value !== wanted) {
      typeInto(win, field, wanted);
      stable = 0;
    } else {
      stable += 1;
    }
    if (stable >= TYPING_STABLE || checks >= TYPING_CHECKS) {
      waitQuiet(win, () => done(answer()));
      return;
    }
    win.setTimeout(check, TYPING_RECHECK_MS);
  };
  win.setTimeout(check, TYPING_RECHECK_MS);
}

const DRAG_MOVES = 6;
const POINTER_ID = 1;

function pressKeys(win, element, keys) {
  const doc = win.document;
  element?.focus?.({ preventScroll: true });
  for (const key of keys) {
    const on = element && !element.contains(doc.activeElement) ? element : (doc.activeElement ?? doc.body);
    const event = (type) => new win.KeyboardEvent(type, { key, code: key, bubbles: true, cancelable: true });
    if (on.dispatchEvent(event('keydown')) && key === 'Escape') {
      const dialog = on.closest('dialog[open]') ?? doc.querySelector('dialog[open]');
      dialog?.requestClose ? dialog.requestClose() : dialog?.close?.();
    }
    on.dispatchEvent(event('keyup'));
  }
}

function touchAt(win, element, type, x, y) {
  if (!win.Touch || !win.TouchEvent) {
    return;
  }
  const touch = new win.Touch({ identifier: POINTER_ID, target: element, clientX: x, clientY: y });
  const held = type === 'touchend' ? [] : [touch];
  element.dispatchEvent(new win.TouchEvent(type, { bubbles: true, cancelable: true, touches: held, targetTouches: held, changedTouches: [touch] }));
}

function dragAcross(win, element, { dx, dy, pointer, from }) {
  const box = element.getBoundingClientRect();
  const start = { x: box.left + box.width * (from?.x ?? 0.5), y: box.top + box.height * (from?.y ?? 0.5) };
  const send = (types, share, buttons) => {
    const at = { clientX: start.x + dx * share, clientY: start.y + dy * share };
    for (const [type, constructor] of types) {
      const Event = win[constructor] ?? win.MouseEvent;
      element.dispatchEvent(new Event(type, { bubbles: true, cancelable: true, button: 0, buttons, pointerId: POINTER_ID, pointerType: pointer, isPrimary: true, view: win, ...at }));
    }
  };
  const touching = (type, share) => pointer === 'touch' && touchAt(win, element, type, start.x + dx * share, start.y + dy * share);

  send([['pointerdown', 'PointerEvent'], ['mousedown', 'MouseEvent']], 0, 1);
  touching('touchstart', 0);
  for (let move = 1; move <= DRAG_MOVES; move++) {
    send([['pointermove', 'PointerEvent'], ['mousemove', 'MouseEvent']], move / DRAG_MOVES, 1);
    touching('touchmove', move / DRAG_MOVES);
  }
  send([['pointerup', 'PointerEvent'], ['mouseup', 'MouseEvent']], 1, 0);
  touching('touchend', 1);
}

const hovered = new WeakMap();

function leaveHover(win, element) {
  const last = hovered.get(win.document);
  if (last && !(last.parentElement ?? last).contains(element)) {
    hovered.delete(win.document);
    hoverOff(win, last);
  }
}

const GESTURES = {
  hover: (win, element) => {
    hovered.set(win.document, element);
    hoverOn(win, element);
    return true;
  },
  key: (win, element, gesture) => {
    pressKeys(win, element, gesture.keys);
    return true;
  },
  scroll: (win, element, gesture) => {
    const container = bySelector(win.document, gesture.within);
    container?.scrollTo({ top: gesture.top, left: gesture.left, behavior: 'instant' });
    return container !== null;
  },
  drag: (win, element, gesture) => {
    if (element) {
      dragAcross(win, element, gesture);
    }
    return element !== null;
  }
};

export function performStep(win, step) {
  if (step.kind === Kind.Navigate) {
    return true;
  }
  const gesture = GESTURES[step.gesture?.type];
  if (gesture) {
    stampSources(win.document);
    return gesture(win, elementFor(win.document, step), step.gesture);
  }
  if (step.kind === Kind.Scroll) {
    win.scrollBy({ top: step.by ?? 0, behavior: 'smooth' });
    return true;
  }
  stampSources(win.document);
  const element = targetOf(win.document, step);
  if (!element) {
    return false;
  }
  if (step.kind === Kind.Input) {
    if (!FIELDS.has(element.tagName)) {
      return false;
    }
    typeInto(win, element, wantedValue(step, element));
    return true;
  }
  if (step.kind === Kind.Hover) {
    hoverOn(win, element);
    return true;
  }
  leaveHover(win, element);
  pressDown(win, element);
  element.click();

  return true;
}

function menuToOpen(win, step) {
  stampSources(win.document);
  if (!step.src && !step.name) {
    return null;
  }
  const candidates = matchCandidates(win.document, step, () => true).map((one) => one.element);
  if (candidates.length === 0 || isRendered(candidates[0])) {
    return null;
  }

  return candidates.map(menuToggleFor).find(Boolean) ?? null;
}

function openMenuFor(win, step, then) {
  const toggle = !step.gesture && [Kind.Click, Kind.Hover].includes(step.kind) ? menuToOpen(win, step) : null;
  if (!toggle) {
    then();
    return;
  }
  pressDown(win, toggle);
  toggle.click();
  waitQuiet(win, then);
}

const srcOf = (element) => element.closest(`[${SOURCE_ATTR}]`)?.getAttribute(SOURCE_ATTR) ?? null;

function peekAt(win, step, done) {
  const toggle = menuToOpen(win, step);
  const target = toggle === null ? elementFor(win.document, step) : null;
  const url = `${win.location.pathname}${win.location.search}`;
  if (toggle) {
    done({ ok: true, url, toggle: { src: srcOf(toggle), name: nameOf(toggle), hit: hitOf(toggle) } });
    return;
  }
  const hit = target === null ? null : hitOf(target);
  done({ ok: true, url, ...(hit ? { hit } : {}), scrollY: Math.round(win.scrollY) });
}

const MAX_SCROLLERS = 20;

export function scrollsOf(win) {
  const { body, documentElement } = win.document;

  return [...win.document.querySelectorAll('*')]
    .filter((element) => element !== body && element !== documentElement && (element.scrollTop > 0 || element.scrollLeft > 0))
    .slice(0, MAX_SCROLLERS)
    .map((element) => ({ selector: selectorOf(win, element), top: Math.round(element.scrollTop), left: Math.round(element.scrollLeft) }));
}

const SCROLL_TO_MARGIN = 16;

function restoreScrolls(win, step, done) {
  const missing = (step.inner ?? []).filter((one) => {
    const element = bySelector(win.document, one.selector);
    element?.scrollTo({ top: one.top, left: one.left, behavior: 'instant' });

    return element === null;
  });
  const target = step.text ? elementWithText(win.document, step.text) : null;
  const top = target ? Math.max(0, Math.round(win.scrollY + target.getBoundingClientRect().top - SCROLL_TO_MARGIN)) : (step.scroll ?? 0);
  win.scrollTo({ top, behavior: 'instant' });
  waitQuiet(win, () => done({ ok: missing.length === 0 && (!step.text || target !== null), url: `${win.location.pathname}${win.location.search}`, scrollY: Math.round(win.scrollY) }));
}

function scrollTo(win, step, done) {
  win.scrollTo({ top: step.scroll ?? 0, behavior: 'instant' });
  waitQuiet(win, () => done({ ok: true, url: `${win.location.pathname}${win.location.search}` }));
}

export function replayStep(win, step, done) {
  if (step.kind === Kind.Scrolls) {
    done({ ok: true, url: `${win.location.pathname}${win.location.search}`, scrollY: Math.round(win.scrollY), inner: scrollsOf(win) });
    return;
  }
  if (step.kind === Kind.Restore) {
    restoreScrolls(win, step, done);
    return;
  }
  if (step.kind === Kind.Peek) {
    peekAt(win, step, done);
    return;
  }
  if (step.kind === Kind.Scroll && !step.gesture && step.scroll !== undefined) {
    scrollTo(win, step, done);
    return;
  }
  openMenuFor(win, step, () => replayOpened(win, step, done));
}

const submits = (step, target) => step.kind === Kind.Submit || target?.closest?.('button, input')?.type === 'submit';

const nameOfField = (field) => field.labels?.[0]?.textContent.trim() || field.getAttribute('aria-label') || field.placeholder || field.name || field.type;

function replayOpened(win, step, done) {
  if (step.kind === Kind.Observe) {
    done({ ok: true, url: `${win.location.pathname}${win.location.search}`, title: win.document.title, text: readable(win), elements: observeStep(win) });
    return;
  }
  if (step.kind === Kind.Go) {
    done({ ok: true, url: step.url });
    win.setTimeout(() => win.location.assign(step.url), 0);
    return;
  }
  if (step.kind === Kind.Locate) {
    const rect = locateStep(win, step);
    done({ ok: rect !== null, url: `${win.location.pathname}${win.location.search}`, ...(rect ? { rect } : {}) });
    return;
  }
  const target = elementFor(win.document, step);
  const hit = target === null ? null : hitOf(target);
  const reply = (answer) => done(hit ? { ...answer, hit } : answer);
  const followed = step.gesture ? null : target;
  const linked = followed !== null && leavesPage(win, followed);
  const away = followed === null ? null : otherSiteOf(win, followed);
  let submitted = null;
  win.document.addEventListener('submit', (event) => (submitted = event), { capture: true, once: true });
  let refused = null;
  const onInvalid = (event) => (refused ??= event.target);
  win.document.addEventListener('invalid', onInvalid, true);
  const ok = performStep(win, step);
  win.document.removeEventListener('invalid', onInvalid, true);
  const loads = linked || (submitted !== null && !submitted.defaultPrevented);
  if (!ok) {
    reply({ ok, url: `${win.location.pathname}${win.location.search}` });
    return;
  }
  if (refused && submitted === null && submits(step, target)) {
    reply({ ok: false, error: `The form was not sent: ${nameOfField(refused)} is not valid`, url: `${win.location.pathname}${win.location.search}` });
    return;
  }
  if (away) {
    reply({ ok, url: away });
    return;
  }
  const answer = () => ({ ok, url: `${win.location.pathname}${win.location.search}` });
  const settle = () => (step.kind === Kind.Input ? keepTyped(win, step, answer, reply) : waitQuiet(win, () => reply(answer())));
  loads ? waitArrival(win, settle) : settle();
}

const failedAt = (index, reason, step) => ({ ok: false, index, reason, step: describeStep(step) });

const opensNothing = (step, before, doc) => step.opens !== undefined && step.kind === Kind.Click && signatureOf(doc) === before;

export function openPath(win, steps, done, index = 0) {
  const [step, ...rest] = steps;
  if (!step) {
    done({ ok: true });
    return;
  }
  const before = signatureOf(win.document);
  if (!performStep(win, step)) {
    done(failedAt(index, PathFailure.NotFound, step));
    return;
  }
  waitQuiet(win, () => {
    if (opensNothing(step, before, win.document)) {
      done(failedAt(index, PathFailure.NoOpen, { ...step, role: step.opens }));
      return;
    }
    openPath(win, rest, done, index + 1);
  });
}
