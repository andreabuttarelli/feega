export enum Scene {
  Tiles = 'tiles',
  Forge = 'forge',
  Sunset = 'sunset',
  Windows = 'windows',
  Terminal = 'terminal',
  Dusk = 'dusk',
  Rings = 'rings',
  Rain = 'rain',
  Skyline = 'skyline',
  Scan = 'scan',
  Trail = 'trail'
}

export const COLS = 150;
export const ROWS = 71;

const INK = '#0a0a0a';
const ORANGE = '#ff5100';
const AMBER = '#ff8a3d';
const BLUE = '#004dff';
const NAVY = '#0038a8';
const DEEP = '#001a66';
const EMBER = '#7a2500';
const CHAR = '#1c0a05';
const WHITE = '#f0eee9';

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
];

const STAR_SEED = 7;
const SUNSET_STAR_SEED = 11;
const STREAK_SEED = 5;
const GRID_STEP = 20;
const TERMINAL_SEED = 21;
const RAIN_SEED = 31;
const SKYLINE_SEED = 41;
const MOUNTAINS = [EMBER, CHAR, NAVY, DEEP];
const RING_PERIOD = 0.32;
const BLOCK = 6;

type Cell = (x: number, y: number) => string;

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ Math.imul(seed + 3266489917, 374761393);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function ridge(x: number, seed: number, amp: number, freq: number): number {
  return Math.sin(x * freq + seed) * amp + Math.sin(x * freq * 2.3 + seed * 1.7) * amp * 0.5 + Math.sin(x * freq * 5.1 + seed * 2.9) * amp * 0.2;
}

function ramp(colors: readonly string[], t: number, x: number, y: number): string {
  const clamped = Math.min(Math.max(t, 0), 0.9999);
  const scaled = clamped * (colors.length - 1);
  const index = Math.floor(scaled);
  const threshold = (BAYER[y % 4][x % 4] + 0.5) / 16;
  return scaled - index > threshold ? colors[index + 1] : colors[index];
}

const forge: Cell = (x, y) => {
  const heat = 1 - Math.hypot((x - COLS * 0.85) * 0.7, (y - ROWS * 1.05) * 1.1) / (COLS * 0.62);
  if (hash(x, y, STAR_SEED) > 0.995 && heat > 0.2) {
    return WHITE;
  }
  return ramp([INK, CHAR, EMBER, ORANGE, AMBER], heat * 1.2, x, y);
};

const sunset: Cell = (x, y) => {
  const horizon = ROWS * 0.7;
  const sunX = COLS * 0.68;
  const distance = Math.hypot(x - sunX, y - horizon);

  if (y >= horizon) {
    const glow = Math.max(0, 1 - Math.abs(x - sunX) / 40);
    return ramp([INK, CHAR, EMBER], glow * (1 - (y - horizon) / (ROWS - horizon)) * 1.2, x, y);
  }
  if (distance < 20) {
    return ramp([ORANGE, AMBER], 1 - (horizon - y) / 20, x, y);
  }
  if (hash(x, y, SUNSET_STAR_SEED) > 0.992 && y < horizon * 0.6) {
    return WHITE;
  }
  return ramp([INK, DEEP, NAVY, EMBER, ORANGE], 1 - Math.min(distance / (ROWS * 0.9), 1), x, y);
};

const tiles: Cell = (x, y) => {
  const streak = hash(Math.floor(y / 2), 3, STREAK_SEED);
  const length = streak * COLS * 0.9;
  if (streak > 0.45 && y % 2 === 0 && x < length && x > length - COLS * 0.35) {
    return ramp([BLUE, WHITE], 1 - (length - x) / (COLS * 0.35), x, y);
  }
  if (x % GRID_STEP === 0 || y % GRID_STEP === 0) {
    return NAVY;
  }
  return ramp([INK, NAVY, BLUE], (x / COLS) * 0.4 + (1 - y / ROWS) * 0.55, x, y);
};

const FRAMES = [
  { x0: COLS * 0.55, x1: COLS * 0.96, y0: ROWS * 0.28, y1: ROWS * 0.7, edge: ORANGE, fill: EMBER },
  { x0: COLS * 0.42, x1: COLS * 0.88, y0: ROWS * 0.12, y1: ROWS * 0.55, edge: BLUE, fill: NAVY }
];

const windows: Cell = (x, y) => {
  for (const frame of FRAMES) {
    if (x < frame.x0 || x > frame.x1 || y < frame.y0 || y > frame.y1) {
      continue;
    }
    const onEdge = x - frame.x0 < 1 || frame.x1 - x < 1 || y - frame.y0 < 1 || frame.y1 - y < 1;
    const onBar = y - frame.y0 < 4;
    return onEdge || onBar ? frame.edge : frame.fill;
  }
  return ramp([INK, DEEP], 1 - y / ROWS, x, y);
};

const terminal: Cell = (x, y) => {
  const line = Math.floor(y / 4);
  const background = ramp([INK, DEEP], y / ROWS, x, y);
  if (y % 4 > 1) {
    return background;
  }
  const indent = Math.floor(hash(line, 1, TERMINAL_SEED) * 4) * 6 + 40;
  const length = 10 + hash(line, 2, TERMINAL_SEED) * COLS * 0.35;
  if (x < indent || x > indent + length) {
    return background;
  }
  return line === 6 ? ORANGE : ramp([NAVY, BLUE], hash(x, line, TERMINAL_SEED + 1), x, y);
};

const dusk: Cell = (x, y) => {
  const horizon = ROWS * 0.55;
  const sunX = COLS * 0.3;
  if (Math.hypot(x - sunX, (y - horizon + 2) * 1.1) < 10 && y < horizon + 4) {
    return AMBER;
  }

  for (let layer = 0; layer < MOUNTAINS.length; layer++) {
    const top = horizon + layer * 5 - 4 + ridge(x, layer * 2.1 + 3, 7 - layer, 0.05 + layer * 0.012);
    if (y >= top) {
      return MOUNTAINS[layer];
    }
  }

  return ramp([DEEP, NAVY, BLUE, ORANGE, AMBER], y / horizon, x, y);
};

const rings: Cell = (x, y) => {
  const distance = Math.hypot((x - COLS * 0.5) * 0.5, (y - ROWS * 0.5) * 1.1);
  const wave = 0.5 + 0.5 * Math.cos(distance * RING_PERIOD * Math.PI);
  return ramp([INK, NAVY, BLUE, ORANGE], wave * (1 - Math.min(distance / 60, 1) * 0.6), x, y);
};

const rain: Cell = (x, y) => {
  const speed = hash(x, 0, RAIN_SEED);
  const offset = hash(x, 1, RAIN_SEED) * ROWS * 2;
  const tail = 8 + speed * 30;
  const head = (offset + x * 3) % (ROWS + tail);
  const behind = head - y;
  if (behind < 0 || behind > tail) {
    return ramp([INK, DEEP], y / ROWS, x, y);
  }
  if (behind < 1) {
    return WHITE;
  }
  return ramp([ORANGE, BLUE, NAVY], behind / tail, x, y);
};

const skyline: Cell = (x, y) => {
  const block = Math.floor(x / BLOCK);
  const height = ROWS * (0.25 + hash(block, 0, SKYLINE_SEED) * 0.5);
  if (y >= ROWS - height) {
    const lit = hash(x, y, SKYLINE_SEED) > 0.82 && x % BLOCK > 0 && y % 3 === 0;
    return lit ? AMBER : CHAR;
  }
  return ramp([DEEP, NAVY, BLUE, ORANGE, AMBER], y / (ROWS * 0.9), x, y);
};

const SCAN_LINE = 0.58;
const PAGE_BLOCKS = [
  { x0: 0.08, x1: 0.92, y0: 0.1, y1: 0.24 },
  { x0: 0.08, x1: 0.46, y0: 0.32, y1: 0.8 },
  { x0: 0.54, x1: 0.92, y0: 0.32, y1: 0.52 },
  { x0: 0.54, x1: 0.92, y0: 0.6, y1: 0.8 }
];

const scan: Cell = (x, y) => {
  const line = ROWS * SCAN_LINE;
  if (Math.abs(y - line) < 1) {
    return ORANGE;
  }
  const lit = y < line;
  for (const block of PAGE_BLOCKS) {
    const inside = x >= COLS * block.x0 && x <= COLS * block.x1 && y >= ROWS * block.y0 && y <= ROWS * block.y1;
    if (inside) {
      return lit ? BLUE : NAVY;
    }
  }
  const glow = Math.max(0, 1 - Math.abs(y - line) / 14);
  return ramp([INK, DEEP, EMBER], glow, x, y);
};

const TRAIL_STEP = 2;
const TRAIL_LENGTH = COLS * 0.8;

const trail: Cell = (x, y) => {
  const centre = ROWS * 0.5 + Math.sin(x * 0.09) * ROWS * 0.24 + Math.sin(x * 0.23) * ROWS * 0.06;
  const along = x / TRAIL_LENGTH;
  if (x < TRAIL_LENGTH && Math.abs(y - centre) < 1.2 && x % TRAIL_STEP === 0) {
    return ramp([BLUE, ORANGE, WHITE], along, x, y);
  }
  if (Math.abs(x - TRAIL_LENGTH) + Math.abs(y - centre) < 3) {
    return WHITE;
  }
  return ramp([INK, DEEP], y / ROWS, x, y);
};

const SCENES: Readonly<Record<Scene, Cell>> = { [Scene.Tiles]: tiles, [Scene.Forge]: forge, [Scene.Sunset]: sunset, [Scene.Windows]: windows,
  [Scene.Terminal]: terminal,
  [Scene.Dusk]: dusk,
  [Scene.Rings]: rings,
  [Scene.Rain]: rain,
  [Scene.Skyline]: skyline,
  [Scene.Scan]: scan,
  [Scene.Trail]: trail
};

export const sceneCell = (scene: Scene, x: number, y: number): string => SCENES[scene](x, y);

export interface Grid {
  readonly cols: number;
  readonly rows: number;
  readonly blackRows?: number;
}

const NIGHT_SEED = 53;
const NIGHT_BLOCK = 7;
const NIGHT_CITY_ROWS = 32;
const NIGHT_SKY_CURVE = 1.4;
const NIGHT_MIN_HEIGHT_ROWS = 12;
const NIGHT_WINDOW_FREE_ROWS = 26;
const NIGHT_WINDOW_ODDS = 0.6;
const NIGHT_SKY = [INK, DEEP, NAVY, BLUE];

export const nightCell =
  ({ rows, blackRows = 0 }: Grid): Cell =>
  (x, y) => {
    const block = Math.floor(x / NIGHT_BLOCK);
    const height = NIGHT_MIN_HEIGHT_ROWS + hash(block, 0, NIGHT_SEED) * (NIGHT_CITY_ROWS - NIGHT_MIN_HEIGHT_ROWS);

    if (y >= rows - height) {
      const lit = hash(x, y, NIGHT_SEED) > NIGHT_WINDOW_ODDS && x % NIGHT_BLOCK > 0 && y % 3 === 0 && y < rows - NIGHT_WINDOW_FREE_ROWS;
      return lit ? AMBER : CHAR;
    }

    const depth = Math.max(0, (y - blackRows) / (rows - blackRows));

    return ramp(NIGHT_SKY, Math.pow(depth, NIGHT_SKY_CURVE), x, y);
  };

const CITY_SEED = 67;
const BLUE_BAND_SHARE = 0.9;
const BLUE_BAND_LEVEL = 0.66;
const BLUE_BAND_CURVE = 1.7;
const SUNSET_SHARE = 0.42;
const SUNSET_WIDTH = 0.45;
const SUNSET_LEVEL = 0.4;
const NIGHT = '#00071c';
const CITY_SKY = ['#000', NIGHT, DEEP, NAVY, BLUE, ORANGE, AMBER];
const FRONT_WALL = '#070302';
const FRONT_DARK_WINDOW = '#160805';
const BACK_WALL = CHAR;
const WINDOW_ODDS = 0.45;
const WINDOW_SIZE = 2;
const WINDOW_PITCH = 4;
const WINDOW_SIDE_MARGIN = 2;
const WINDOW_ROOF_MARGIN = 3;
const WINDOW_FLOOR_MARGIN = 3;

enum Crown {
  Flat,
  Antenna,
  Tank,
  Step,
}

const CROWNS = [Crown.Flat, Crown.Flat, Crown.Antenna, Crown.Tank, Crown.Step];
const CROWN_RISE: Record<Crown, number> = { [Crown.Flat]: 0, [Crown.Antenna]: 5, [Crown.Tank]: 3, [Crown.Step]: 3 };

type RowSpec = { minWidth: number; maxWidth: number; minShare: number; maxShare: number; maxGap: number; seed: number };

type Tower = { left: number; width: number; height: number; crown: Crown };

const FRONT_ROW: RowSpec = { minWidth: 8, maxWidth: 14, minShare: 0.12, maxShare: 0.24, maxGap: 2, seed: CITY_SEED };
const BACK_ROW: RowSpec = { minWidth: 6, maxWidth: 12, minShare: 0.1, maxShare: 0.2, maxGap: 0, seed: CITY_SEED + 9 };

const between = (low: number, high: number, t: number): number => low + Math.floor(t * (high - low + 1));

const towersAcross = (cols: number, rows: number, spec: RowSpec): (Tower | undefined)[] => {
  const columns: (Tower | undefined)[] = new Array(cols).fill(undefined);
  let left = -between(0, spec.maxWidth - 1, hash(0, 0, spec.seed));
  let index = 0;

  while (left < cols) {
    const width = between(spec.minWidth, spec.maxWidth, hash(index, 1, spec.seed));
    const share = spec.minShare + hash(index, 2, spec.seed) * (spec.maxShare - spec.minShare);
    const crown = CROWNS[between(0, CROWNS.length - 1, hash(index, 3, spec.seed))];
    const tower = { left, width, height: Math.round(share * rows), crown };

    for (let x = Math.max(left, 0); x < Math.min(left + width, cols); x++) {
      columns[x] = tower;
    }

    left += width + between(0, spec.maxGap, hash(index, 4, spec.seed));
    index++;
  }

  return columns;
};

const crownRise = (tower: Tower, x: number): number => {
  const local = x - tower.left;
  const mid = Math.floor(tower.width / 2);

  if (tower.crown === Crown.Antenna) {
    return local === mid ? CROWN_RISE[Crown.Antenna] : 0;
  }

  if (tower.crown === Crown.Tank) {
    return Math.abs(local - mid) <= 1 ? CROWN_RISE[Crown.Tank] : 0;
  }

  if (tower.crown === Crown.Step) {
    return local >= 2 && local < tower.width - 2 ? CROWN_RISE[Crown.Step] : 0;
  }

  return 0;
};

const windowColour = (tower: Tower, x: number, above: number): string => {
  const across = x - tower.left - WINDOW_SIDE_MARGIN;
  const down = tower.height - above - WINDOW_ROOF_MARGIN;
  const fits = across >= 0 && down >= 0 && above >= WINDOW_FLOOR_MARGIN;
  const inside = across % WINDOW_PITCH < WINDOW_SIZE && down % WINDOW_PITCH < WINDOW_SIZE;
  const room = tower.width - WINDOW_SIDE_MARGIN * 2;
  const complete = Math.floor(across / WINDOW_PITCH) * WINDOW_PITCH + WINDOW_SIZE <= room;

  if (!fits || !inside || !complete) {
    return FRONT_WALL;
  }

  const lit = hash(tower.left + Math.floor(across / WINDOW_PITCH), Math.floor(down / WINDOW_PITCH), CITY_SEED) > WINDOW_ODDS;
  if (!lit) {
    return FRONT_DARK_WINDOW;
  }

  return hash(Math.floor(across / WINDOW_PITCH), Math.floor(down / WINDOW_PITCH), CITY_SEED + 1) > 0.5 ? AMBER : ORANGE;
};

export const cityCell = ({ cols, rows }: { cols: number; rows: number }): Cell => {
  const front = towersAcross(cols, rows, FRONT_ROW);
  const back = towersAcross(cols, rows, BACK_ROW);

  return (x, y) => {
    const above = rows - y;
    const near = front[x];
    const far = back[x];

    if (near && above <= near.height + crownRise(near, x)) {
      return above <= near.height ? windowColour(near, x, above) : FRONT_WALL;
    }

    if (far && above <= far.height + crownRise(far, x)) {
      return BACK_WALL;
    }

    const rise = above / rows;
    const blue = Math.pow(Math.max(0, 1 - rise / BLUE_BAND_SHARE), BLUE_BAND_CURVE) * BLUE_BAND_LEVEL;
    const centre = Math.exp(-Math.pow((x - cols / 2) / (cols * SUNSET_WIDTH), 2));
    const sunset = Math.max(0, 1 - rise / SUNSET_SHARE) * centre * SUNSET_LEVEL;

    return ramp(CITY_SKY, blue + sunset, x, y);
  };
};
