export enum WaveMood {
  Waiting = 'waiting',
  Done = 'done'
}

export enum Tone {
  Paper = 'paper',
  Blue = 'blue',
  Glow = 'glow'
}

export type Rgb = { r: number; g: number; b: number };

export const TONE_RGB: Record<Tone, Rgb> = {
  [Tone.Paper]: { r: 241, g: 239, b: 233 },
  [Tone.Blue]: { r: 52, g: 110, b: 255 },
  [Tone.Glow]: { r: 150, g: 185, b: 255 }
};

export type Group = { tone: Tone; alpha: number; rects: Float32Array };

export type Frame = { groups: Group[]; eye: { x: number; y: number } };

export enum Fade {
  Near = 'near',
  Edges = 'edges'
}

export type Stage = { width: number; height: number; cx: number; cy: number; fade?: Fade };

export const STAGE: Stage = { width: 390, height: 520, cx: 195, cy: 254 };
export const CELL = 9;
export const DOT = CELL - 2;
export const STEPS_PER_SECOND = 14;
export const FACE_SIZE = 96;
export const EYE_WIDTH = 12;
export const EYE_HEIGHT = 21;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const BAYER_SIDE = 4;
const LEVELS = 4;
const LEVEL_ALPHA = [0.035, 0.16, 0.38, 0.68, 1];
const FAINT_BUCKETS = 3;
const MIN_ALPHA = 0.006;
const PAPER_SHARE = 0.75;
const HOLE_RADIUS = 64;
const GLOW_RADIUS = 150;
const BLUE_RADIUS = 205;
const FADE_START = 56;
const FADE_LENGTH = 215;
const FEATHER = 60;
const RING = { [WaveMood.Waiting]: { width: 27, direction: 1, floor: 440 }, [WaveMood.Done]: { width: 34, direction: -1, floor: 500 } };
const SPEED = 1.35;
const SWIRL = 0.9;
const DRIFT = 0.35;
const LOOK_SECONDS = 1.6;
const LOOK_EASE_SECONDS = 0.3;
const LOOKS: ReadonlyArray<readonly [number, number]> = [[0, 0], [7, -7], [0, 0], [-8, -4], [0, 0], [0, 8], [0, 0]];
const OFFSET_X = 1.5;
const OFFSET_Y = 2;
const FRAME_NUDGE = 1;

type Cell = { x: number; y: number; r: number; a: number; bayer: number };

const FADES: Record<Fade, (cell: Cell, stage: Stage, floor: number) => number> = {
  [Fade.Near]: ({ y, r }, _stage, floor) => Math.max(0, 1 - (r - FADE_START) / FADE_LENGTH) * Math.min(1, Math.max(0, (floor - y) / FEATHER)),
  [Fade.Edges]: ({ x, y }, { width, height, cx, cy }) => {
    const across = Math.min(cx, width - cx) - CELL * 2;
    const along = Math.min(cy, height - cy) - CELL * 2;
    const out = Math.hypot((x + CELL / 2 - cx) / across, (y + CELL / 2 - cy) / along);
    const inner = HOLE_RADIUS / along;

    return Math.max(0, Math.min(1, (1 - out) / (1 - inner)));
  }
};

const cellsOf = ({ width, height, cx, cy }: Stage): Cell[] => {
  const cells: Cell[] = [];
  for (let gy = 0; gy < Math.ceil(height / CELL); gy += 1) {
    for (let gx = 0; gx < Math.ceil(width / CELL); gx += 1) {
      const x = gx * CELL + OFFSET_X;
      const y = gy * CELL + OFFSET_Y;
      const dx = x + CELL / 2 - cx - FRAME_NUDGE;
      const dy = y + CELL / 2 - cy - FRAME_NUDGE;
      const r = Math.hypot(dx, dy);
      if (r >= HOLE_RADIUS) {
        cells.push({ x, y, r, a: Math.atan2(dy, dx), bayer: (BAYER[(gy % BAYER_SIDE) * BAYER_SIDE + (gx % BAYER_SIDE)] + 0.5) / 16 });
      }
    }
  }

  return cells;
};

const toneOf = (level: number, r: number): Tone => {
  if (level === LEVELS && r < GLOW_RADIUS) {
    return Tone.Glow;
  }

  return level > 0 && r < BLUE_RADIUS ? Tone.Blue : Tone.Paper;
};

const smooth = (t: number) => t * t * (3 - 2 * t);

export const stepOf = (seconds: number): number => Math.floor(seconds * STEPS_PER_SECOND) / STEPS_PER_SECOND;

export function eyeAt(seconds: number): { x: number; y: number } {
  const index = Math.floor(seconds / LOOK_SECONDS) % LOOKS.length;
  const to = LOOKS[index];
  const from = LOOKS[(index + LOOKS.length - 1) % LOOKS.length];
  const eased = smooth(Math.min(1, (seconds % LOOK_SECONDS) / LOOK_EASE_SECONDS));

  return { x: from[0] + (to[0] - from[0]) * eased, y: from[1] + (to[1] - from[1]) * eased };
}

export type Wave = { frame: (seconds: number) => Frame };

export function waveOf(mood: WaveMood, stage: Stage = STAGE): Wave {
  const { width, direction, floor } = RING[mood];
  const cells = cellsOf(stage).map((cell) => ({ ...cell, fade: FADES[stage.fade ?? Fade.Near](cell, stage, floor) }));

  return {
    frame: (seconds) => {
      const step = stepOf(seconds);
      const buckets = new Map<string, number[]>();

      for (const { x, y, r, a, bayer, fade } of cells) {
        const wave = Math.max(0, Math.cos(r / width + direction * step * SPEED + Math.sin(a * 2 + step * DRIFT) * SWIRL)) ** 2;
        const level = Math.min(LEVELS, Math.floor(wave * 1.05 * fade * LEVELS + bayer));
        const faint = level === 0 ? Math.ceil(fade * FAINT_BUCKETS) / FAINT_BUCKETS : 1;
        const alpha = LEVEL_ALPHA[level] * (level === 0 ? faint : 1);
        if (alpha < MIN_ALPHA) {
          continue;
        }

        const tone = toneOf(level, r);
        const key = `${tone}:${alpha.toFixed(4)}`;
        const bucket = buckets.get(key);
        bucket ? bucket.push(x, y) : buckets.set(key, [x, y]);
      }

      const groups = [...buckets].map(([key, rects]) => {
        const [tone, alpha] = key.split(':');

        return { tone: tone as Tone, alpha: Number(alpha) * (tone === Tone.Paper ? PAPER_SHARE : 1), rects: Float32Array.from(rects) };
      });

      return { groups, eye: eyeAt(seconds) };
    }
  };
}
