export const CALM_MS = 300;
const SLICE_MS = 4;
const BREATH_MS = 16;

type Work = () => unknown;
type Deps = { now?: () => number; failed?: (error: unknown) => void };

export function calmWatch({ now = () => performance.now(), failed = (error) => setTimeout(() => reportError(error)) }: Deps = {}) {
  const waiting: Work[] = [];
  const watchers = new Set<(moving: boolean) => void>();
  let moving = false;
  let still: ReturnType<typeof setTimeout> | undefined;
  let next: ReturnType<typeof setTimeout> | undefined;

  function attempt(work: Work) {
    try {
      work();
    } catch (error) {
      failed(error);
    }
  }

  function drain() {
    next = undefined;
    const until = now() + SLICE_MS;
    while (!moving && waiting.length > 0 && now() < until) {
      attempt(waiting.shift()!);
    }
    if (!moving && waiting.length > 0) {
      next = setTimeout(drain, BREATH_MS);
    }
  }

  function tell(to: boolean) {
    moving = to;
    watchers.forEach((heard) => attempt(() => heard(to)));
  }

  function stopped() {
    tell(false);
    drain();
  }

  return {
    moved() {
      clearTimeout(still);
      clearTimeout(next);
      still = setTimeout(stopped, CALM_MS);
      moving || tell(true);
    },

    run(work: Work) {
      if (moving || waiting.length > 0) {
        waiting.push(work);
        return;
      }
      work();
    },

    rest: () => new Promise<void>((resolve) => (moving || waiting.length > 0 ? void waiting.push(resolve) : resolve())),

    watch(heard: (moving: boolean) => void) {
      watchers.add(heard);

      return () => void watchers.delete(heard);
    }
  };
}

export const calm = calmWatch();
