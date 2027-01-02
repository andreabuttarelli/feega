type Rgb = readonly [number, number, number];
type GlowPoint = { rgb: Rgb; x: number; y: number; reach: number; speed: number; phase: number };

export const GLOW_CELL_PX = 6;
export const GLOW_HEIGHT_PX = 180;
export const GLOW_STEPS_PER_SECOND = 14;

const BLUE: Rgb = [52, 110, 255];
const DEEP_BLUE: Rgb = [24, 58, 190];
const ICE: Rgb = [150, 185, 255];
const ORANGE: Rgb = [255, 106, 0];
const AMBER: Rgb = [255, 160, 64];

const POINTS: readonly GlowPoint[] = [
  { rgb: DEEP_BLUE, x: 0.08, y: 1, reach: 0.34, speed: 0.31, phase: 0 },
  { rgb: BLUE, x: 0.34, y: 1.05, reach: 0.3, speed: 0.43, phase: 2.1 },
  { rgb: ORANGE, x: 0.6, y: 1.1, reach: 0.24, speed: 0.37, phase: 4.4 },
  { rgb: AMBER, x: 0.72, y: 1.2, reach: 0.16, speed: 0.59, phase: 1.2 },
  { rgb: BLUE, x: 0.94, y: 1, reach: 0.28, speed: 0.29, phase: 3.3 },
  { rgb: ICE, x: 0.46, y: 1.15, reach: 0.14, speed: 0.67, phase: 5.2 }
];

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const BAYER_SIDE = 4;
const BAYER_CELLS = BAYER_SIDE * BAYER_SIDE;
const DRIFT_X = 0.14;
const DRIFT_Y = 0.22;
const BREATH = 0.18;
const LEVELS = 5;
const MAX_ALPHA = 170;
const EDGE_NOISE = 0.22;
const CHANNELS = 4;

const thresholdAt = (x: number, y: number) => (BAYER[(y % BAYER_SIDE) * BAYER_SIDE + (x % BAYER_SIDE)] + 0.5) / BAYER_CELLS;

const placed = (seconds: number) =>
  POINTS.map(({ rgb, x, y, reach, speed, phase }) => {
    const turn = seconds * speed + phase;

    return { rgb, x: x + Math.sin(turn) * DRIFT_X, y: y + Math.cos(turn * 1.3) * DRIFT_Y, reach: reach * (1 + Math.sin(turn * 1.7) * BREATH) };
  });

export function paintGlow(pixels: Uint8ClampedArray, columns: number, rows: number, seconds: number): void {
  const points = placed(seconds);

  for (let row = 0; row < rows; row += 1) {
    const v = (row + 0.5) / rows;

    for (let column = 0; column < columns; column += 1) {
      const u = (column + 0.5) / columns;
      const threshold = thresholdAt(column, row);
      let light = 0;
      let best = 0;
      let rgb = BLUE;

      for (const [index, point] of points.entries()) {
        const dx = (u - point.x) / point.reach;
        const dy = (v - point.y) / 0.7;
        const weight = Math.exp(-(dx * dx + dy * dy));
        const ranked = weight * (1 + (index % 2 ? threshold : 1 - threshold) * EDGE_NOISE);
        light += weight;

        if (ranked > best) {
          best = ranked;
          rgb = point.rgb;
        }
      }

      const level = Math.min(LEVELS, Math.floor(Math.min(1, light) * v * LEVELS + threshold));
      const at = (row * columns + column) * CHANNELS;
      pixels[at] = rgb[0];
      pixels[at + 1] = rgb[1];
      pixels[at + 2] = rgb[2];
      pixels[at + 3] = (level / LEVELS) * MAX_ALPHA;
    }
  }
}
