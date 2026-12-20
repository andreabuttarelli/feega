type Rgb = readonly [number, number, number];

export type CitySize = { cols: number; rows: number };
export type CityCell = (x: number, y: number) => Rgb;

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
];

const CITY_SEED = 71;
const STAR_SEED = 97;

const SKY_QUANT_STEPS = 14;
const SKY_DITHER_SPREAD = 0.065;

const WINDOW_SIZE = 1;
const WINDOW_PITCH = 2;
const WINDOW_SIDE_MARGIN = 2;
const WINDOW_ROOF_MARGIN = 3;
const WINDOW_FLOOR_MARGIN = 3;

const Crown = {
  Flat: 0,
  Antenna: 1,
  Tank: 2,
  Step: 3
} as const;
type Crown = (typeof Crown)[keyof typeof Crown];

const CROWNS: readonly Crown[] = [Crown.Flat, Crown.Flat, Crown.Antenna, Crown.Tank, Crown.Step];
const CROWN_RISE: Record<Crown, number> = {
  [Crown.Flat]: 0,
  [Crown.Antenna]: 5,
  [Crown.Tank]: 3,
  [Crown.Step]: 3
};

type RowSpec = { minWidth: number; maxWidth: number; minShare: number; maxShare: number; maxGap: number; seed: number };
type Tower = { left: number; width: number; height: number; crown: Crown };

const FRONT_ROW: RowSpec = { minWidth: 8, maxWidth: 14, minShare: 0.14, maxShare: 0.28, maxGap: 2, seed: CITY_SEED };
const BACK_ROW: RowSpec = { minWidth: 6, maxWidth: 12, minShare: 0.12, maxShare: 0.23, maxGap: 0, seed: CITY_SEED + 9 };

type SkyPalette = {
  top: Rgb;
  upper: Rgb;
  mid: Rgb;
  horizon: Rgb;
  glow: Rgb;
  frontWall: Rgb;
  backWall: Rgb;
  darkWindow: Rgb;
  cloud: Rgb;
};

const NIGHT: SkyPalette = {
  top: [0, 0, 0],
  upper: [3, 5, 12],
  mid: [9, 17, 42],
  horizon: [19, 32, 70],
  glow: [30, 46, 90],
  frontWall: [6, 7, 10],
  backWall: [12, 15, 24],
  darkWindow: [12, 14, 21],
  cloud: [24, 34, 62]
};

const DAWN: SkyPalette = {
  top: [0, 0, 0],
  upper: [8, 12, 30],
  mid: [48, 30, 60],
  horizon: [168, 72, 46],
  glow: [214, 128, 76],
  frontWall: [10, 9, 13],
  backWall: [22, 18, 29],
  darkWindow: [21, 18, 27],
  cloud: [154, 92, 78]
};

const DAY: SkyPalette = {
  top: [4, 18, 56],
  upper: [14, 46, 120],
  mid: [34, 84, 168],
  horizon: [82, 134, 198],
  glow: [148, 180, 216],
  frontWall: [13, 18, 27],
  backWall: [25, 36, 54],
  darkWindow: [34, 48, 70],
  cloud: [158, 186, 218]
};

const SUNSET: SkyPalette = {
  top: [0, 0, 0],
  upper: [6, 10, 26],
  mid: [14, 38, 94],
  horizon: [192, 66, 20],
  glow: [224, 114, 52],
  frontWall: [9, 9, 12],
  backWall: [18, 16, 25],
  darkWindow: [18, 17, 24],
  cloud: [176, 92, 60]
};

const AMBER: Rgb = [214, 130, 62];
const ORANGE: Rgb = [196, 82, 26];
const WARM_LAMP: Rgb = [226, 184, 118];
const STAR_BLUE: Rgb = [140, 168, 220];
const STAR_WHITE: Rgb = [196, 204, 222];
const MOON_LIT: Rgb = [204, 208, 214];
const SUN_CORE: Rgb = [238, 214, 158];
const SUN_RIM: Rgb = [222, 124, 58];
const BEACON: Rgb = [212, 64, 52];

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

const smooth = (t: number): number => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};

const hash = (x: number, y: number, seed: number): number => {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ Math.imul(seed + 3266489917, 374761393);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const between = (low: number, high: number, t: number): number => low + Math.floor(t * (high - low + 1));

const lerpRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t)
];

const lerpPalette = (a: SkyPalette, b: SkyPalette, t: number): SkyPalette => ({
  top: lerpRgb(a.top, b.top, t),
  upper: lerpRgb(a.upper, b.upper, t),
  mid: lerpRgb(a.mid, b.mid, t),
  horizon: lerpRgb(a.horizon, b.horizon, t),
  glow: lerpRgb(a.glow, b.glow, t),
  frontWall: lerpRgb(a.frontWall, b.frontWall, t),
  backWall: lerpRgb(a.backWall, b.backWall, t),
  darkWindow: lerpRgb(a.darkWindow, b.darkWindow, t),
  cloud: lerpRgb(a.cloud, b.cloud, t)
});

const paletteAt = (phase: number): SkyPalette => {
  const p = ((phase % 1) + 1) % 1;

  if (p < 0.18) {
    return NIGHT;
  }

  if (p < 0.3) {
    return lerpPalette(NIGHT, DAWN, smooth((p - 0.18) / 0.12));
  }

  if (p < 0.42) {
    return lerpPalette(DAWN, DAY, smooth((p - 0.3) / 0.12));
  }

  if (p < 0.62) {
    return DAY;
  }

  if (p < 0.74) {
    return lerpPalette(DAY, SUNSET, smooth((p - 0.62) / 0.12));
  }

  if (p < 0.88) {
    return lerpPalette(SUNSET, NIGHT, smooth((p - 0.74) / 0.14));
  }

  return NIGHT;
};

const sampleRamp = (colors: readonly Rgb[], t: number): Rgb => {
  const scaled = Math.min(Math.max(t, 0), 0.9999) * (colors.length - 1);
  const index = Math.floor(scaled);
  return lerpRgb(colors[index], colors[index + 1], scaled - index);
};

const softDither = (colors: readonly Rgb[], t: number, x: number, y: number): Rgb => {
  const bayer = (BAYER[y & 3][x & 3] + 0.5) / 16 - 0.5;
  const shifted = clamp01(t + bayer * SKY_DITHER_SPREAD);
  const quantized = Math.round(shifted * SKY_QUANT_STEPS) / SKY_QUANT_STEPS;
  return sampleRamp(colors, quantized);
};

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

export type Skyline = {
  cols: number;
  rows: number;
  front: (Tower | undefined)[];
  back: (Tower | undefined)[];
};

export const buildSkyline = ({ cols, rows }: CitySize): Skyline => ({
  cols,
  rows,
  front: towersAcross(cols, rows, FRONT_ROW),
  back: towersAcross(cols, rows, BACK_ROW)
});

export const cityCycleCell = (skyline: Skyline, phase: number): CityCell => {
  const { cols, rows, front, back } = skyline;
  const p = ((phase % 1) + 1) % 1;
  const pal = paletteAt(p);
  const skyStops: readonly Rgb[] = [pal.top, pal.upper, pal.mid, pal.horizon, pal.glow];

  const sunAngle = (p - 0.25) * Math.PI * 2;
  const sunElevation = Math.sin(sunAngle);
  const sunX = cols * (0.5 - 0.42 * Math.cos(sunAngle));
  const sunY = rows * (0.82 - 0.52 * sunElevation);
  const sunRadius = Math.max(3.2, rows * 0.058);

  const moonAngle = sunAngle + Math.PI;
  const moonElevation = Math.sin(moonAngle);
  const moonX = cols * (0.5 - 0.4 * Math.cos(moonAngle));
  const moonY = rows * (0.78 - 0.48 * moonElevation);
  const moonRadius = Math.max(2.4, rows * 0.04);

  const nightStrength = smooth(clamp01((-sunElevation + 0.16) / 0.52));
  const dayStrength = smooth(clamp01((sunElevation + 0.08) / 0.45));
  const goldenStrength = clamp01(1 - Math.abs(sunElevation - 0.06) / 0.34);
  const beaconOn = Math.sin(p * Math.PI * 28) > 0.25;
  const cloudShift = phase * 42;

  const windowAt = (tower: Tower, x: number, above: number): Rgb => {
    const across = x - tower.left - WINDOW_SIDE_MARGIN;
    const down = tower.height - above - WINDOW_ROOF_MARGIN;
    const fits = across >= 0 && down >= 0 && above >= WINDOW_FLOOR_MARGIN;
    const inside = across % WINDOW_PITCH < WINDOW_SIZE && down % WINDOW_PITCH < WINDOW_SIZE;
    const room = tower.width - WINDOW_SIDE_MARGIN * 2;
    const complete = Math.floor(across / WINDOW_PITCH) * WINDOW_PITCH + WINDOW_SIZE <= room;

    if (!fits || !inside || !complete) {
      return pal.frontWall;
    }

    const wx = tower.left + Math.floor(across / WINDOW_PITCH);
    const wy = Math.floor(down / WINDOW_PITCH);
    const baseRoll = hash(wx, wy, CITY_SEED);
    const flicker = 0.06 * Math.sin(p * Math.PI * 6 + baseRoll * 24);
    const threshold = 0.94 - nightStrength * 0.42 - goldenStrength * 0.12;

    if (baseRoll + flicker > threshold) {
      const tone = hash(wx, wy, CITY_SEED + 1);
      if (tone > 0.72) {
        return WARM_LAMP;
      }

      return tone > 0.34 ? AMBER : ORANGE;
    }

    return pal.darkWindow;
  };

  return (x, y) => {
    const above = rows - y;
    const near = front[x];
    const far = back[x];

    if (near) {
      const rise = crownRise(near, x);
      const top = near.height + rise;
      if (above <= top) {
        if (near.crown === Crown.Antenna && above === top && rise > 0 && beaconOn && nightStrength > 0.25) {
          return BEACON;
        }

        return above <= near.height ? windowAt(near, x, above) : pal.frontWall;
      }
    }

    if (far && above <= far.height + crownRise(far, x)) {
      return pal.backWall;
    }

    const heightFrac = y / Math.max(rows, 1);
    const topFade = smooth((heightFrac - 0.03) / 0.18);
    const horizonGlow = Math.pow(clamp01(heightFrac), 1.45) * 0.86;
    const sunHalo =
      sunElevation > -0.22
        ? Math.pow(clamp01(1 - Math.hypot(x - sunX, (y - sunY) * 1.15) / (rows * 0.52)), 2.2) *
          (0.22 + goldenStrength * 0.28) *
          topFade
        : 0;
    const skyBase = softDither(skyStops, clamp01(horizonGlow + sunHalo), x, y);

    if (sunElevation > -0.18 && topFade > 0.05) {
      const dist = Math.hypot(x - sunX, (y - sunY) * 1.05);
      if (dist < sunRadius) {
        const coreT = clamp01(1 - dist / sunRadius);
        const sunColor = lerpRgb(SUN_RIM, SUN_CORE, coreT * (0.45 + dayStrength * 0.55));
        return lerpRgb(skyBase, sunColor, (0.34 + 0.44 * coreT) * topFade);
      }
    }

    if (moonElevation > -0.12 && nightStrength > 0.2 && topFade > 0.05) {
      const dist = Math.hypot(x - moonX, (y - moonY) * 1.05);
      const cut = Math.hypot(x - (moonX + moonRadius * 0.48), (y - (moonY - moonRadius * 0.14)) * 1.05);
      if (dist < moonRadius && cut > moonRadius * 0.82) {
        return lerpRgb(skyBase, MOON_LIT, 0.52 * nightStrength * topFade);
      }
    }

    if (nightStrength > 0.16 && heightFrac > 0.1 && heightFrac < 0.72) {
      const starRoll = hash(x, y, STAR_SEED);
      if (starRoll > 0.991) {
        const twinkle = 0.45 + 0.55 * Math.sin(p * Math.PI * 18 + hash(x, y, STAR_SEED + 3) * 12.56);
        const starWeight = twinkle * nightStrength * topFade * 0.36;
        if (starWeight > 0.08) {
          const starTint = starRoll > 0.996 ? STAR_WHITE : STAR_BLUE;
          return lerpRgb(skyBase, starTint, starWeight);
        }
      }
    }

    if (heightFrac > 0.2 && heightFrac < 0.68) {
      const cx = x - cloudShift;
      const bandA = Math.sin(cx * 0.048 + 0.6) * 0.5 + Math.sin(cx * 0.11 - 1.1) * 0.5;
      const bandB = Math.cos(cx * 0.032 + y * 0.15);
      const puff = bandA * 0.55 + bandB * 0.45;
      const verticalMask = Math.exp(-Math.pow((heightFrac - 0.44) / 0.14, 2));
      const cloudAmt = puff * verticalMask;
      const cloudCutoff = 0.44 - dayStrength * 0.1;

      if (cloudAmt > cloudCutoff) {
        const edge = clamp01((cloudAmt - cloudCutoff) * 2.4);
        const bayer = (BAYER[y & 3][x & 3] + 0.5) / 16 - 0.5;
        const blend = clamp01(edge + bayer * 0.18) * (0.14 + dayStrength * 0.16 + goldenStrength * 0.12) * topFade;
        return lerpRgb(skyBase, pal.cloud, blend);
      }
    }

    return skyBase;
  };
};
