export type Rgb = [number, number, number];

type Lch = { l: number; c: number; h: number };

export enum Ground {
  Dark = 'dark',
  Brand = 'brand',
  Paper = 'paper'
}

export type PostColours = { colours: [string, string, string, string]; ink: string };

export const WHITE = '#ffffff';
export const NIGHT = '#0b0b0c';
export const LEAST_CONTRAST = 3;

const MIN_CHROMA = 0.055;
const LEAST_LIT_CHROMA = 0.13;
const APART = 32;
const WARM = { from: 330, to: 125, toward: 72 };
const COOL_TOWARD = 235;
const SHIFT = 42;
const NEAR = 12;
const FULL_TURN = 360;
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const CALL = /^(rgba?|hsla?|oklch)\(([^)]+)\)$/i;

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

const toLinear = (part: number): number => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4);

const toDisplay = (part: number): number => (part <= 0.0031308 ? part * 12.92 : 1.055 * part ** (1 / 2.4) - 0.055);

const hexOf = (rgb: Rgb): string => `#${rgb.map((part) => Math.round(clamp(part, 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`;

function lchOf(rgb: Rgb): Lch {
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(a, bb), h: ((Math.atan2(bb, a) * 180) / Math.PI + FULL_TURN) % FULL_TURN };
}

function linearOf({ l, c, h }: Lch): Rgb {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;

  return [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z];
}

const inGamut = (rgb: Rgb): boolean => rgb.every((part) => part >= -0.001 && part <= 1.001);

function colourOf(lch: Lch): string {
  let c = lch.c;
  while (c > 0 && !inGamut(linearOf({ ...lch, c }))) {
    c -= 0.004;
  }

  return hexOf(linearOf({ ...lch, c: Math.max(c, 0) }).map((part) => toDisplay(clamp(part, 0, 1))) as Rgb);
}

const numberIn = (text: string, whole: number): number => (text.endsWith('%') ? (parseFloat(text) / 100) * whole : parseFloat(text));

function hslOf(h: number, s: number, l: number): Rgb {
  const part = (n: number) => {
    const k = (n + h / 30) % 12;

    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };

  return [part(0), part(8), part(4)];
}

const CALLS: Record<string, (parts: string[]) => Rgb> = {
  rgb: (parts) => parts.map((one) => numberIn(one, 255) / 255) as Rgb,
  hsl: ([h, s, l]) => hslOf(parseFloat(h), numberIn(s, 1), numberIn(l, 1)),
  oklch: ([l, c, h]) => linearOf({ l: numberIn(l, 1), c: numberIn(c, 0.4), h: parseFloat(h) }).map((part) => toDisplay(clamp(part, 0, 1))) as Rgb
};

export function rgbOf(text: string): Rgb | null {
  const value = text.trim();
  if (HEX.test(value)) {
    const digits = value.length === 4 ? [...value.slice(1)].map((one) => one + one).join('') : value.slice(1);

    return [0, 2, 4].map((at) => parseInt(digits.slice(at, at + 2), 16) / 255) as Rgb;
  }
  const call = CALL.exec(value);
  const rgb = call && CALLS[call[1].toLowerCase().replace(/^(rgb|hsl)a$/, '$1')](call[2].split(/[\s,/]+/).filter(Boolean).slice(0, 3));

  return rgb && rgb.every(Number.isFinite) ? (rgb.map((part) => clamp(part, 0, 1)) as Rgb) : null;
}

const lightOf = (hex: string): number => {
  const [r, g, b] = rgbOf(hex)!.map(toLinear);

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export function contrastOf(one: string, other: string): number {
  const [low, high] = [lightOf(one), lightOf(other)].sort((a, b) => a - b);

  return (high + 0.05) / (low + 0.05);
}

export const inkFor = (ground: string): string => (contrastOf(ground, WHITE) >= LEAST_CONTRAST ? WHITE : NIGHT);

const apart = (one: number, other: number): number => Math.min(Math.abs(one - other), FULL_TURN - Math.abs(one - other));

function towards(h: number): number {
  const warm = h >= WARM.from || h <= WARM.to;
  const goal = warm ? WARM.toward : COOL_TOWARD;
  const gap = ((goal - h + FULL_TURN * 1.5) % FULL_TURN) - FULL_TURN / 2;

  return (h + clamp(gap, -SHIFT, SHIFT) + FULL_TURN) % FULL_TURN;
}

export type Brand = { main: Lch; second: Lch } | null;

const lchIn = (text: string): Lch[] => {
  const rgb = rgbOf(text);
  const lch = rgb && lchOf(rgb);

  return lch && lch.c >= MIN_CHROMA ? [lch] : [];
};

const byChroma = (list: Lch[]): Lch[] => [...list].sort((a, b) => b.c - a.c);

export function brandOf(accent: string, colours: string[]): Brand {
  const found = colours.flatMap(lchIn);
  const main = lchIn(accent)[0] ?? byChroma(found)[0];
  if (!main) {
    return null;
  }
  const other = byChroma(found.filter((one) => apart(one.h, main.h) >= APART))[0];
  const h = towards(main.h);

  return { main, second: other ?? { l: clamp(main.l + (apart(h, main.h) < NEAR ? 0.2 : 0.12), 0.3, 0.86), c: main.c * 0.92, h } };
}

const OLIVE = { from: 88, to: 128, gold: 78, chroma: 0.16 };

function lit({ l, c, h }: Lch, low: number, high: number): string {
  const turnsOlive = l > high && h > OLIVE.from && h < OLIVE.to;

  return colourOf(turnsOlive ? { l: high, c: OLIVE.chroma, h: OLIVE.gold } : { l: clamp(l, low, high), c: Math.max(c, LEAST_LIT_CHROMA), h });
}

const MONO: Record<Ground, PostColours> = {
  [Ground.Dark]: { colours: [NIGHT, '#7d7d80', '#d6d6d4', WHITE], ink: WHITE },
  [Ground.Brand]: { colours: ['#161617', '#4a4a4d', '#4a4a4d', WHITE], ink: WHITE },
  [Ground.Paper]: { colours: ['#f5f5f3', '#161617', '#a3a39f', WHITE], ink: NIGHT }
};

function onBrand(main: Lch): PostColours {
  const ground = colourOf(main);
  const ink = inkFor(ground);
  const deep = colourOf({ l: main.l * 0.52, c: main.c * 0.8, h: main.h });

  return ink === WHITE ? { colours: [ground, deep, deep, WHITE], ink } : { colours: [ground, colourOf({ l: main.l * 0.78, c: main.c, h: main.h }), WHITE, colourOf({ l: 0.3, c: main.c * 0.6, h: main.h })], ink };
}

export function postColours(brand: Brand, ground: Ground): PostColours {
  if (!brand) {
    return MONO[ground];
  }
  const { main, second } = brand;
  if (ground === Ground.Brand) {
    return onBrand(main);
  }
  if (ground === Ground.Dark) {
    return { colours: [colourOf({ l: 0.13, c: 0.022, h: main.h }), lit(main, 0.56, 0.78), lit(second, 0.62, 0.84), colourOf({ l: 0.965, c: 0.018, h: second.h })], ink: WHITE };
  }

  return { colours: [colourOf({ l: 0.972, c: 0.011, h: second.h }), lit(main, 0.5, 0.8), lit(second, 0.55, 0.8), WHITE], ink: NIGHT };
}
