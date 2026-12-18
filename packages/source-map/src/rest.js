export const REST = 'feega:rest';
export const REST_ATTR = 'data-feega-rest';

const RULES = '*,*::before,*::after{animation-play-state:paused!important}';

const natives = new WeakMap();

export const nextFrame = (win) => natives.get(win) ?? win.requestAnimationFrame?.bind(win);

export function restable(win) {
  const native = win.requestAnimationFrame?.bind(win);
  const cancelNative = win.cancelAnimationFrame?.bind(win);
  if (!native) {
    return { rest: () => undefined };
  }
  natives.set(win, native);
  const held = new Map();
  let resting = false;
  let heldId = 0;

  win.requestAnimationFrame = (run) => {
    if (!resting) {
      return native(run);
    }
    heldId -= 1;
    held.set(heldId, run);

    return heldId;
  };
  win.cancelAnimationFrame = (id) => {
    if (!held.delete(id)) {
      cancelNative?.(id);
    }
  };

  function pauseStyles() {
    const style = win.document.createElement('style');
    style.setAttribute(REST_ATTR, '');
    style.textContent = RULES;
    (win.document.head ?? win.document.documentElement).appendChild(style);
  }

  function wake() {
    win.document.querySelectorAll(`style[${REST_ATTR}]`).forEach((style) => style.remove());
    const runs = [...held.values()];
    held.clear();
    runs.forEach((run) => native(run));
  }

  return {
    rest(on) {
      if (on === resting) {
        return;
      }
      resting = on;
      if (on) {
        pauseStyles();
        return;
      }
      wake();
    }
  };
}
