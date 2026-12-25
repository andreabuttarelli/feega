import type { Raster } from './pixel-diff';

const CHANNELS = 4;
const OPAQUE = 255;
const BAND_HEIGHT = 120;
const LINE_HEIGHT = 18;
const LINE_GAP = 10;
const GLYPH_WIDTH = 7;
const MARGIN = 64;
const SHIFT = 40;
const TALL = { width: 1440, height: 8000 };
const DESKTOP = { width: 1440, height: 900 };

export type Size = { width: number; height: number };

export type Pair = { name: string; before: Raster; after: Raster };

const random = (seed: number) => {
  let state = seed >>> 0;

  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;

    return state / 4294967296;
  };
};

const blank = ({ width, height }: Size): Raster => ({ width, height, data: new Uint8ClampedArray(width * height * CHANNELS) });

const fill = (picture: Raster, x0: number, y0: number, w: number, h: number, rgba: number[]) => {
  for (let y = y0; y < Math.min(y0 + h, picture.height); y++) {
    for (let x = x0; x < Math.min(x0 + w, picture.width); x++) {
      picture.data.set(rgba, (y * picture.width + x) * CHANNELS);
    }
  }
};

export function page(size: Size, seed = 1): Raster {
  const picture = blank(size);
  const next = random(seed);
  for (let y = 0; y < size.height; y += BAND_HEIGHT) {
    const tint = 200 + Math.floor(next() * 55);
    fill(picture, 0, y, size.width, BAND_HEIGHT, [tint, tint, 255 - (y % 40), OPAQUE]);
    for (let line = y + 8; line + LINE_HEIGHT < y + BAND_HEIGHT; line += LINE_HEIGHT + LINE_GAP) {
      for (let x = MARGIN; x < size.width - MARGIN; ) {
        const word = (2 + Math.floor(next() * 8)) * GLYPH_WIDTH;
        fill(picture, x, line, word, LINE_HEIGHT - 6, [30, 30, 40, OPAQUE]);
        x += word + GLYPH_WIDTH * 2;
      }
    }
  }

  return picture;
}

const copy = (picture: Raster): Raster => ({ ...picture, data: new Uint8ClampedArray(picture.data) });

const noise = (size: Size, seed: number): Raster => {
  const picture = blank(size);
  const next = random(seed);
  for (let at = 0; at < picture.data.length; at++) {
    picture.data[at] = Math.floor(next() * 256);
  }

  return picture;
};

const shifted = (picture: Raster): Raster => {
  const out = copy(picture);
  const from = Math.floor(picture.height / 3);
  const rows = Math.floor(picture.height / 3);
  const stride = picture.width * CHANNELS;
  out.data.copyWithin((from + SHIFT) * stride, from * stride, (from + rows) * stride);

  return out;
};

const faded = (picture: Raster, alpha: number): Raster => {
  const out = copy(picture);
  for (let at = 3; at < out.data.length; at += CHANNELS) {
    out.data[at] = alpha;
  }

  return out;
};

const nudged = (picture: Raster, amount: number): Raster => {
  const out = copy(picture);
  for (let at = 0; at < out.data.length; at += CHANNELS) {
    out.data[at] = Math.min(255, out.data[at] + amount);
  }

  return out;
};

const textChanged = (picture: Raster): Raster => {
  const out = copy(picture);
  fill(out, MARGIN, BAND_HEIGHT * 2 + 8, 300, LINE_HEIGHT - 6, [200, 30, 30, OPAQUE]);

  return out;
};

export function pairs(): Pair[] {
  const desktop = page(DESKTOP);
  const tall = page(TALL, 7);
  const clear = faded(desktop, 0);

  return [
    { name: 'identical', before: desktop, after: copy(desktop) },
    { name: 'small text change', before: desktop, after: textChanged(desktop) },
    { name: 'shifted section', before: desktop, after: shifted(desktop) },
    { name: 'different heights', before: desktop, after: page({ width: DESKTOP.width, height: 1300 }) },
    { name: 'different widths and heights', before: page({ width: 1280, height: 800 }), after: desktop },
    { name: 'transparent pixels', before: faded(desktop, 128), after: clear },
    { name: 'transparent against opaque', before: clear, after: desktop },
    { name: 'difference of exactly the tolerance', before: desktop, after: nudged(desktop, 8) },
    { name: 'difference over the tolerance', before: desktop, after: nudged(desktop, 9) },
    { name: 'fully different', before: noise(DESKTOP, 3), after: noise(DESKTOP, 4) },
    { name: 'empty against page', before: blank({ width: 0, height: 0 }), after: desktop },
    { name: 'tall page 1440x8000', before: tall, after: textChanged(tall) }
  ];
}

export const GOLDEN: Record<string, { changed: number; digest: string }> = {
  identical: { changed: 0, digest: '7503474832648ee1' },
  'small text change': { changed: 3600, digest: 'e49e48d811b5d625' },
  'shifted section': { changed: 307424, digest: '41de25e09ab041cc' },
  'different heights': { changed: 576000, digest: '1d31f466489fe58d' },
  'different widths and heights': { changed: 980460, digest: '78d4d2bc69181fff' },
  'transparent pixels': { changed: 1296000, digest: '700a775f88ce69ba' },
  'transparent against opaque': { changed: 1296000, digest: '700a775f88ce69ba' },
  'difference of exactly the tolerance': { changed: 0, digest: 'd30e613f3b2cefcb' },
  'difference over the tolerance': { changed: 1045236, digest: 'df80821fafed57ae' },
  'fully different': { changed: 1295973, digest: '5db6c58bb61963a4' },
  'empty against page': { changed: 1296000, digest: '700a775f88ce69ba' },
  'tall page 1440x8000': { changed: 3600, digest: 'eb13740dc275a87c' }
};
