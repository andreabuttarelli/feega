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

  function wake() {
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
      if (!on) {
        wake();
      }
    }
  };
}
