export enum Rest {
  Closed = 'closed',
  Open = 'open'
}

export const ACTIONS_WIDTH = 168;

const SETTLE_FRACTION = 1 / 3;

export const offsetOf = (rest: Rest): number => (rest === Rest.Open ? -ACTIONS_WIDTH : 0);

export const clampDrag = (rest: Rest, dx: number): number => Math.min(0, Math.max(-ACTIONS_WIDTH, offsetOf(rest) + dx));

export function settle(dx: number, from: Rest): Rest {
  const passed = Math.abs(dx) > ACTIONS_WIDTH * SETTLE_FRACTION;
  const leftwards = dx < 0;

  if (from === Rest.Closed) {
    return passed && leftwards ? Rest.Open : Rest.Closed;
  }

  return passed && !leftwards ? Rest.Closed : Rest.Open;
}
