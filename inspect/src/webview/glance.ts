export enum Life {
  Still = 'still',
  Alive = 'alive'
}

export enum Look {
  Blink = 'blink',
  Up = 'up',
  UpRight = 'up-right',
  UpLeft = 'up-left',
  Down = 'down',
  Left = 'left',
  Right = 'right'
}

export type Eyes = { x: number; y: number; squash: number; ms: number };

export type Glance = { look: Look; pauseMs: number; holdMs: number };

export const PAUSE_MIN_MS = 6000;
export const PAUSE_MAX_MS = 14000;
export const HOLD_MIN_MS = 800;
export const HOLD_MAX_MS = 1600;
export const BLINK_HOLD_MS = 140;
const BLINK_SHARE = 0.2;
const LOOK_MS = 300;
const BLINK_MS = 110;

export const REST: Eyes = { x: 0, y: 0, squash: 1, ms: LOOK_MS };

export const GLANCE: Record<Look, Eyes> = {
  [Look.Blink]: { x: 0, y: 0, squash: 0.1, ms: BLINK_MS },
  [Look.Up]: { x: 0, y: -3, squash: 1, ms: LOOK_MS },
  [Look.UpRight]: { x: 2, y: -2, squash: 1, ms: LOOK_MS },
  [Look.UpLeft]: { x: -2, y: -2, squash: 1, ms: LOOK_MS },
  [Look.Down]: { x: 0, y: 3, squash: 1, ms: LOOK_MS },
  [Look.Left]: { x: -3, y: 0, squash: 1, ms: LOOK_MS },
  [Look.Right]: { x: 3, y: 0, squash: 1, ms: LOOK_MS }
};

const LOOKS = [Look.Up, Look.UpRight, Look.UpLeft, Look.Down, Look.Left, Look.Right];

const between = (low: number, high: number, draw: number) => Math.round(low + (high - low) * draw);

export function nextGlance(previous: Look | null, random: () => number): Glance {
  const pauseMs = between(PAUSE_MIN_MS, PAUSE_MAX_MS, random());

  if (previous !== Look.Blink && random() < BLINK_SHARE) {
    return { look: Look.Blink, pauseMs, holdMs: BLINK_HOLD_MS };
  }

  const options = LOOKS.filter((look) => look !== previous);
  const look = options[Math.min(options.length - 1, Math.floor(random() * options.length))];

  return { look, pauseMs, holdMs: between(HOLD_MIN_MS, HOLD_MAX_MS, random()) };
}
