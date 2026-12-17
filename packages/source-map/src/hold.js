export const HOLD_RELEASE = 'feega:hold-release';

const FOCUS_LEAVING = ['blur', 'focusout', 'visibilitychange', 'pagehide'];
const BACKGROUND_CLICKS = ['pointerdown', 'mousedown', 'mouseup', 'click'];
const ESCAPE = 'Escape';

const holds = new WeakMap();

const fromUser = (event) => event.isTrusted;

export function releaseHold(win) {
  holds.get(win)?.();
}

export function holdOpen(win, isUser = fromUser) {
  if (holds.has(win)) {
    return;
  }
  const doc = win.document;
  const listening = [];
  const listen = (target, type, handler) => {
    target.addEventListener(type, handler, true);
    listening.push(() => target.removeEventListener(type, handler, true));
  };
  const stop = (event) => event.stopImmediatePropagation();
  const background = (event) => [doc, doc.body, doc.documentElement].includes(event.target) && stop(event);
  const escape = (event) => event.key === ESCAPE && stop(event);
  const letGo = () => {
    listening.forEach((remove) => remove());
    holds.delete(win);
  };

  holds.set(win, letGo);
  listen(win, 'pointerdown', (event) => isUser(event) && letGo());
  FOCUS_LEAVING.forEach((type) => (listen(win, type, stop), listen(doc, type, stop)));
  BACKGROUND_CLICKS.forEach((type) => listen(win, type, background));
  listen(win, 'keydown', escape);
}
