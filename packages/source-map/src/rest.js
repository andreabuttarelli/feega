export const REST = 'feega:rest';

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

  let paused = [];

  function pauseAnimations() {
    paused = (win.document?.getAnimations?.() ?? []).filter((animation) => animation.playState === 'running');
    paused.forEach((animation) => animation.pause());
  }

  function playAnimations() {
    paused.forEach((animation) => animation.play());
    paused = [];
  }

  function wake() {
    const runs = [...held.values()];
    held.clear();
    runs.forEach((run) => native(run));
    playAnimations();
  }

  return {
    rest(on) {
      if (on === resting) {
        return;
      }
      resting = on;
      if (!on) {
        wake();
        return;
      }
      pauseAnimations();
    }
  };
}

const embeddedRests = new WeakMap();
const BRIDGE_MARK = Symbol.for('feega.source-map.bridge');

function withoutBridge(win) {
  try {
    return !win[BRIDGE_MARK];
  } catch {
    return false;
  }
}

export function restFrame(frame, on) {
  const win = frame.contentWindow;
  if (!win) {
    return;
  }
  win.postMessage({ type: REST, on }, '*');
  if (!withoutBridge(win)) {
    return;
  }
  if (!embeddedRests.has(win)) {
    embeddedRests.set(win, restable(win));
  }
  embeddedRests.get(win).rest(on);
}
