import { forceElement, forceState } from './forced-state.js';
import { menusOf, shown } from './hover.js';
import { selectorOf } from './step-match.js';

export const Gesture = { Hover: 'hover', Key: 'key', Scroll: 'scroll', Drag: 'drag' };

export const KEY_PAUSE_MS = 700;
export const SCROLL_PAUSE_MS = 500;
export const HOVER_STAY_MS = 500;
const SCROLL_INTENT_MS = 1000;
const DRAG_MIN_PX = 30;
const NAME_MAX = 40;
const OWN_ATTRIBUTE = 'data-feega';
const RECORDED_KEYS = new Set(['Escape', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']);
const CLICKABLE = '[role="option"], [role="switch"], [role="menuitemradio"], [role="menuitemcheckbox"], [onclick]';
const NATIVE_PRESS = 'a[href], button, summary, input[type="submit"], input[type="button"]';
const TEXT_ENTRY = 'textarea, [contenteditable]:not([contenteditable="false"]), input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"])';
const COMBOBOX = '[role="combobox"], [aria-controls], [aria-activedescendant]';
const SECRET_FIELD = 'input[type="password"], input[type="email"], input[type="tel"]';
const OWN_ARROWS = 'input[type="range"], input[type="radio"], select';
const OWN_CONTROL = ':scope > a, :scope > button';
const POPUPS = '[role="menu"], [role="listbox"]';

export function nameOfPlain(element) {
  const given = element.getAttribute('aria-label') || element.getAttribute('title');
  if (given) {
    return given.trim();
  }
  const text = (element.textContent ?? '').trim().replace(/\s+/g, ' ');

  return text.length > NAME_MAX ? '' : text;
}

function pointerHolder(win, target) {
  if (win.getComputedStyle(target).cursor !== 'pointer') {
    return null;
  }
  let holder = target;
  while (holder.parentElement && holder.parentElement !== target.ownerDocument.body && win.getComputedStyle(holder.parentElement).cursor === 'pointer') {
    holder = holder.parentElement;
  }

  return holder;
}

export function clickableOf(win, target) {
  const label = target.closest?.('label');
  if (label?.control) {
    return null;
  }

  return target.closest?.(CLICKABLE) ?? pointerHolder(win, target);
}

export function watchChange(win) {
  const doc = win.document;
  const url = win.location.href;
  let changed = false;
  const note = (records) => {
    changed ||= records.some((record) => !record.attributeName?.startsWith(OWN_ATTRIBUTE));
  };
  const observer = new win.MutationObserver(note);
  observer.observe(doc.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });

  return () => {
    note(observer.takeRecords());
    observer.disconnect();

    return changed || win.location.href !== url;
  };
}

function keysFor(event) {
  const target = event.target;
  if (!RECORDED_KEYS.has(event.key) || event.altKey || event.ctrlKey || event.metaKey || target.matches?.(SECRET_FIELD)) {
    return null;
  }
  if (event.key === 'Escape') {
    return event.key;
  }
  if (target.matches?.(TEXT_ENTRY) && !target.matches(COMBOBOX)) {
    return null;
  }
  const pressed = event.key === 'Enter' && target.closest?.(NATIVE_PRESS);

  return pressed || target.matches?.(OWN_ARROWS) ? null : event.key;
}

const within = (win, element) => ({ type: Gesture.Scroll, within: selectorOf(win, element), top: Math.round(element.scrollTop), left: Math.round(element.scrollLeft) });

export function gesturesOf(win, { isOn, snapshot, emit, isSettled, controlOf }) {
  const doc = win.document;
  let keys = null;
  let scrolling = null;
  let intent = null;
  let drag = null;
  let hoverTimer = null;
  let hovered = null;
  let held = null;
  let seen = new WeakSet();
  let dragged = false;

  function flushKeys() {
    if (!keys) {
      return;
    }
    const { snap, presses, timer } = keys;
    win.clearTimeout(timer);
    keys = null;
    emit(snap, { type: Gesture.Key, keys: presses });
  }

  function onKey(event) {
    const key = isOn() ? keysFor(event) : null;
    if (!key) {
      return;
    }
    flushScroll();
    const target = event.target;
    const snap = keys?.snap ?? snapshot(target);
    const changed = watchChange(win);
    const focused = doc.activeElement;
    win.setTimeout(() => {
      if (!(changed() || doc.activeElement !== focused)) {
        return;
      }
      win.clearTimeout(keys?.timer);
      keys = { snap: keys?.snap ?? snap, presses: [...(keys?.presses ?? []), key], timer: win.setTimeout(flushKeys, KEY_PAUSE_MS) };
    }, 0);
  }

  function flushScroll() {
    if (!scrolling) {
      return;
    }
    const { element, snap, timer } = scrolling;
    win.clearTimeout(timer);
    scrolling = null;
    emit(snap, within(win, element));
  }

  const onIntent = (event) => {
    intent = { target: event.target, at: Date.now() };
  };

  function onScroll(event) {
    const element = event.target;
    if (!isOn() || element === doc || element.matches?.(TEXT_ENTRY) || !intent || !element.contains(intent.target) || Date.now() - intent.at > SCROLL_INTENT_MS) {
      return;
    }
    intent.at = Date.now();
    if (scrolling && scrolling.element !== element) {
      flushScroll();
    }
    win.clearTimeout(scrolling?.timer);
    scrolling = { element, snap: scrolling?.snap ?? snapshot(element), timer: win.setTimeout(flushScroll, SCROLL_PAUSE_MS) };
  }

  function press(event) {
    flushKeys();
    if (scrolling && !scrolling.element.contains(event.target)) {
      flushScroll();
    }
    if (!isOn()) {
      return;
    }
    checkHover();
    win.clearTimeout(hoverTimer);
    onIntent(event);
    const target = event.target;
    drag = target.matches?.(`${TEXT_ENTRY}, ${OWN_ARROWS}`) ? null : { snap: snapshot(target), target, x: event.clientX, y: event.clientY, pointer: event.pointerType || 'mouse', changed: watchChange(win) };
  }

  function release(x, y) {
    if (!drag) {
      return;
    }
    const { snap, target, pointer, changed } = drag;
    const dx = Math.round(x - drag.x);
    const dy = Math.round(y - drag.y);
    const from = { x: drag.x, y: drag.y };
    drag = null;
    if (Math.hypot(dx, dy) < DRAG_MIN_PX) {
      changed();
      return;
    }
    dragged = true;
    win.setTimeout(() => {
      if (!changed() || scrolling?.element.contains(target)) {
        return;
      }
      const box = snap.rect;
      const share = (at, start, size) => (size > 0 ? Math.min(1, Math.max(0, (at - start) / size)) : 0.5);
      emit(snap, { type: Gesture.Drag, dx, dy, pointer, from: { x: share(from.x, box.x, box.w), y: share(from.y, box.y, box.h) } });
    }, 0);
  }

  const onUp = (event) => release(event.clientX, event.clientY);
  const onTouchEnd = (event) => release(event.changedTouches[0].clientX, event.changedTouches[0].clientY);

  const menusNow = () => new WeakSet(menusOf(doc).filter((menu) => shown(win, menu)));

  function rebase() {
    if (!held) {
      seen = menusNow();
    }
  }

  const near = (target, menu) => menu.matches(POPUPS) || (menu.parentElement !== doc.body && menu.parentElement.contains(target));

  const triggerFor = (target, menu) => (menu.contains(target) ? (menu.parentElement.querySelector(OWN_CONTROL) ?? menu.parentElement) : (controlOf(target) ?? target));

  function checkHover() {
    const target = hovered;
    hovered = null;
    win.clearTimeout(hoverTimer);
    if (!target?.isConnected || held || !isOn()) {
      return;
    }
    if (!isSettled()) {
      hovered = target;
      hoverTimer = win.setTimeout(checkHover, HOVER_STAY_MS);
      return;
    }
    const menu = menusOf(doc).find((one) => !seen.has(one) && shown(win, one) && near(target, one));
    if (!menu) {
      return;
    }
    const trigger = triggerFor(target, menu);
    held = { holder: menu.parentElement === doc.body ? trigger : menu.parentElement, menu };
    forceElement(doc, trigger, 'hover');
    emit(snapshot(trigger), { type: Gesture.Hover });
  }

  function releaseHover() {
    if (held) {
      held = null;
      forceState(doc, '', null);
    }
  }

  function onOver(event) {
    if (!isOn() || (event.pointerType && event.pointerType !== 'mouse')) {
      return;
    }
    const target = event.target;
    if (held) {
      if (held.holder.contains(target) || held.menu.contains(target)) {
        return;
      }
      releaseHover();
    }
    hovered = target;
    win.clearTimeout(hoverTimer);
    hoverTimer = win.setTimeout(checkHover, HOVER_STAY_MS);
  }

  const LISTENERS = [['keydown', onKey], ['scroll', onScroll], ['wheel', onIntent], ['touchmove', onIntent], ['pointerdown', press], ['pointerup', onUp], ['touchend', onTouchEnd], ['pointerover', onOver]];

  return {
    start() {
      LISTENERS.forEach(([type, listener]) => doc.addEventListener(type, listener, { capture: true, passive: true }));
      seen = menusNow();
    },
    stop() {
      win.clearTimeout(keys?.timer);
      win.clearTimeout(scrolling?.timer);
      keys = null;
      scrolling = null;
      LISTENERS.forEach(([type, listener]) => doc.removeEventListener(type, listener, { capture: true }));
      win.clearTimeout(hoverTimer);
      hovered = null;
      drag = null;
      releaseHover();
    },
    rebase,
    endedDrag() {
      const was = dragged;
      dragged = false;

      return was;
    }
  };
}
