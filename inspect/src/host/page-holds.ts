export const HOLD_LIMIT_MS = 2000;

type Waiting = { turn: number; done: () => void };

export function pageHolds(limitMs = HOLD_LIMIT_MS) {
  let freed = 0;
  const waiting = new Set<Waiting>();

  return {
    wait: (turn: number) =>
      new Promise<void>((resolve) => {
        if (!(turn > freed)) {
          resolve();
          return;
        }
        const one = { turn, done: () => (clearTimeout(timer), waiting.delete(one), resolve()) };
        const timer = setTimeout(one.done, limitMs);
        waiting.add(one);
      }),

    free(turn: number) {
      freed = Math.max(freed, turn);
      [...waiting].filter((one) => one.turn <= freed).forEach((one) => one.done());
    }
  };
}

export const heldPages = pageHolds();
