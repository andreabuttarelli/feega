export const STILL_MS = 1500;

export function beforeEdit() {
  let waiting: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function now() {
    clearTimeout(timer);
    const run = waiting;
    waiting = null;
    run?.();
  }

  function stir() {
    if (waiting === null) {
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(now, STILL_MS);
  }

  function want(run: () => void) {
    waiting = run;
    stir();

    return () => {
      waiting = waiting === run ? null : waiting;
    };
  }

  return { want, stir, now };
}
