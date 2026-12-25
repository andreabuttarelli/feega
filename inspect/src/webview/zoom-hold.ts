export const QUIET_MS = 120;
export const REDRAW_MS = 100;
export const RENEW_MS = 1500;
const REDRAW_RATIO = 1.8;

type Deps = { hold: (turn: number) => void; free: (turn: number) => void; now?: () => number };

export function zoomHold({ hold, free, now = () => Date.now() }: Deps) {
  let turn = now();
  let held: { scale: number; since: number } | null = null;
  let last: number | null = null;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let again: ReturnType<typeof setTimeout> | undefined;

  function start(scale: number) {
    turn = Math.max(turn + 1, now());
    held = { scale, since: now() };
    hold(turn);
  }

  function release() {
    held = null;
    free(turn);
  }

  function stop() {
    clearTimeout(quiet);
    clearTimeout(again);
    again = undefined;
    held && release();
  }

  const outgrown = (scale: number) => held !== null && (Math.max(scale / held.scale, held.scale / scale) > REDRAW_RATIO || now() - held.since > RENEW_MS);

  function zoomed(scale: number) {
    clearTimeout(quiet);
    quiet = setTimeout(stop, QUIET_MS);
    if (again !== undefined) {
      return;
    }
    if (outgrown(scale)) {
      release();
      again = setTimeout(() => ((again = undefined), start(last!)), REDRAW_MS);
      return;
    }
    held ?? start(scale);
  }

  return {
    seen(scale: number, holds: boolean) {
      const changed = last !== null && last !== scale;
      last = scale;
      if (!holds) {
        stop();
        return;
      }
      changed && zoomed(scale);
    },
    stop
  };
}
