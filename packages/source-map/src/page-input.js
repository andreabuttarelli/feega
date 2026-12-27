import { coverPage } from './page-cover.js';
import { nextFrame } from './rest.js';

export const INPUT = 'feega:input';
export const INPUT_ON = 'feega:input:on';
export const INPUT_EVENT = 'feega:input:event';
export const SCROLL_KEY = 'feega:scroll-key';

export const ScrollPhase = { Start: 'scrollstart', End: 'scrollend' };

const SENT = ['pointerdown', 'pointerup', 'pointercancel', 'click', 'dblclick', 'contextmenu'];
const PINCH = ['gesturestart', 'gesturechange'];
const CROSSINGS = { pointerover: 'mouseenter', pointerout: 'mouseleave' };
const BLOCKED = ['pointerenter', 'pointerleave', 'mousedown', 'mouseup', 'mousemove', 'mouseover', 'mouseout', 'mouseenter', 'mouseleave', 'auxclick', 'touchstart', 'touchmove', 'touchend', 'dragstart', 'dragenter', 'dragover', 'drop'];
const PASSIVE = new Set(['touchstart', 'touchmove']);
const RESTING_POINTER = { kind: 'pointermove', button: -1, buttons: 0, detail: 0, pointerId: 1, pointerType: 'mouse', shiftKey: false, altKey: false, metaKey: false, ctrlKey: false };
const PRIMARY_BUTTON = 0;
const FRAME_MS = 16;
const SCROLL_QUIET_MS = 150;
const INPUT_QUIET_MS = 600;
const SAME_SPOT_PX = 1;
const SCROLLBAR_MAX_PX = 24;
const LINE_PX = 40;
const PAGE_SHARE = 0.875;

const KEY_STEPS = {
  ArrowUp: () => [0, -LINE_PX],
  ArrowDown: () => [0, LINE_PX],
  ArrowLeft: () => [-LINE_PX, 0],
  ArrowRight: () => [LINE_PX, 0],
  PageUp: (box) => [0, -box.clientHeight * PAGE_SHARE],
  PageDown: (box) => [0, box.clientHeight * PAGE_SHARE],
  Home: (box) => [0, -box.scrollHeight],
  End: (box) => [0, box.scrollHeight],
  Space: (box, shift) => [0, box.clientHeight * PAGE_SHARE * (shift ? -1 : 1)]
};

const trusted = (e) => e.isTrusted;

const pointOf = (e) => ({ x: e.clientX, y: e.clientY });

const factsOf = (e, spot) => ({ ...Object.fromEntries(Object.keys(RESTING_POINTER).map((name) => [name, e[name]])), kind: e.type, ...spot });

const inBar = (at, inner, client) => inner - client <= SCROLLBAR_MAX_PX && at >= client;

const onScrollbar = (win, e) => {
  const { clientWidth, clientHeight } = win.document.documentElement;

  return inBar(e.clientX, win.innerWidth, clientWidth) || inBar(e.clientY, win.innerHeight, clientHeight);
};

const preciseSpot = (e, last) => {
  const near = last && Math.abs(last.x - e.clientX) <= SAME_SPOT_PX && Math.abs(last.y - e.clientY) <= SAME_SPOT_PX;

  return near ? last : pointOf(e);
};

export function pageInput(win, { send, onscroll, accept = trusted }) {
  const doc = win.document;
  const cover = coverPage(win);
  const now = () => win.performance.now();
  let listening = null;
  let pending = null;
  let queued = false;
  let last = null;
  let holding = false;
  let scrolling = false;
  let lastScroll = 0;
  let lastInput = -INPUT_QUIET_MS;

  const forward = (input) => send({ type: INPUT_EVENT, ...input });
  const ours = (e) => accept(e) && (holding || !onScrollbar(win, e));

  const block = (e) => {
    e.stopImmediatePropagation();
    PASSIVE.has(e.type) || e.preventDefault();
  };

  function sendMove() {
    const move = pending;
    pending = null;
    move && forward(move);
  }

  function flush() {
    queued = false;
    if (!pending || (scrolling && !holding)) {
      return;
    }
    cover.aim(pending);
    sendMove();
  }

  function schedule() {
    if (queued) {
      return;
    }
    queued = true;
    (nextFrame(win) ?? ((run) => win.setTimeout(run, FRAME_MS)))(flush);
  }

  function moved(e) {
    if (!ours(e)) {
      return;
    }
    block(e);
    last = pointOf(e);
    pending = factsOf(e, last);
    schedule();
  }

  function acted(e) {
    if (!ours(e)) {
      return;
    }
    block(e);
    sendMove();
    last = preciseSpot(e, last);
    holding = e.buttons !== 0;
    if (e.type === 'pointerdown' && e.button === PRIMARY_BUTTON) {
      doc.documentElement.setPointerCapture?.(e.pointerId);
    }
    forward(factsOf(e, last));
  }

  function crossed(e) {
    if (!accept(e)) {
      return;
    }
    block(e);
    if (e.relatedTarget !== null || holding) {
      return;
    }
    if (e.type === 'pointerout') {
      pending = null;
      last = null;
    }
    forward({ ...factsOf(e, pointOf(e)), kind: CROSSINGS[e.type] });
  }

  function wheeled(e) {
    lastInput = now();
    if (accept(e) && (e.ctrlKey || e.metaKey)) {
      forward({ ...factsOf(e, pointOf(e)), deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode });
    }
  }

  function pinched(e) {
    if (accept(e) && !(win.navigator.maxTouchPoints > 0)) {
      e.preventDefault();
      forward({ ...factsOf(e, pointOf(e)), scale: e.scale });
    }
  }

  function endScroll() {
    scrolling = false;
    onscroll(ScrollPhase.End);
    forward({ kind: ScrollPhase.End });
  }

  function settle() {
    if (!scrolling) {
      return;
    }
    if (now() - lastScroll < SCROLL_QUIET_MS && now() - lastInput < INPUT_QUIET_MS) {
      win.setTimeout(settle, SCROLL_QUIET_MS);
      return;
    }
    endScroll();
    pending ??= last && { ...RESTING_POINTER, ...last };
    pending && schedule();
  }

  function scrolled() {
    lastScroll = now();
    if (scrolling || lastScroll - lastInput >= INPUT_QUIET_MS) {
      return;
    }
    scrolling = true;
    onscroll(ScrollPhase.Start);
    forward({ kind: ScrollPhase.Start });
    win.setTimeout(settle, SCROLL_QUIET_MS);
  }

  function start() {
    listening = new win.AbortController();
    const listen = (type, handle, passive = false) => win.addEventListener(type, handle, { capture: true, passive, signal: listening.signal });
    listen('pointermove', moved);
    SENT.forEach((type) => listen(type, acted));
    Object.keys(CROSSINGS).forEach((type) => listen(type, crossed));
    BLOCKED.forEach((type) => listen(type, (e) => ours(e) && block(e), PASSIVE.has(type)));
    listen('wheel', wheeled, true);
    PINCH.forEach((type) => listen(type, pinched));
    listen('scroll', scrolled, true);
    cover.on();
  }

  function stop() {
    listening.abort();
    listening = null;
    pending = null;
    last = null;
    holding = false;
    cover.off();
    scrolling && endScroll();
  }

  return {
    turn(on) {
      if (on === (listening !== null)) {
        return;
      }
      on ? start() : stop();
    },

    key({ key, shiftKey }) {
      const box = cover.scroller() ?? doc.scrollingElement ?? doc.documentElement;
      const [left, top] = KEY_STEPS[key]?.(box, shiftKey) ?? [0, 0];
      lastInput = now();
      box.scrollBy({ left, top, behavior: 'smooth' });
    }
  };
}
